"""
Ɗemngal AI drafts (ASR) on Modal.

Every 10 minutes a tiny CPU job asks Supabase: "any new recordings without a
draft?" If yes, it starts a T4 GPU worker that runs both models on them and
writes the drafts back:

  ai_draft      model A  facebook/mms-1b-all + "ful" adapter  (main draft)
  second_draft  model B  SalimDiallo/mms-1b-pular-asr        ("Try other model")

Each draft is {"text", "unsure", "model"}: "unsure" lists the positions of
words the model was not confident about (the wavy underline in the app).

Nothing here is "verified". Drafts only save typing for Experts and the admin.

Deploy:   modal deploy asr/modal_app.py      (or the GitHub Action)
Try once: modal run asr/modal_app.py         (drafts whatever is waiting now)

Needs a Modal Secret named "demngal-supabase" with SUPABASE_URL and
SUPABASE_SECRET_KEY (see asr/README.md).
"""
from __future__ import annotations

import gc
import os
import subprocess
import time
from datetime import datetime, timezone

import modal

APP_NAME = "demngal-asr"
SR = 16000
CHUNK_S = 30            # long stories are cut into 30 s pieces
BATCH = 40              # recordings per run
UNSURE_BELOW = 0.70     # word confidence under this = underlined

MODELS = {
    "ai_draft": {"id": "facebook/mms-1b-all", "target_lang": "ful", "label": "facebook/mms-1b-all + ful adapter"},
    "second_draft": {"id": "SalimDiallo/mms-1b-pular-asr", "target_lang": None, "label": "SalimDiallo/mms-1b-pular-asr"},
}

app = modal.App(APP_NAME)
secret = modal.Secret.from_name("demngal-supabase", required_keys=["SUPABASE_URL", "SUPABASE_SECRET_KEY"])
hf_cache = modal.Volume.from_name("demngal-hf-cache", create_if_missing=True)

light = modal.Image.debian_slim(python_version="3.11").uv_pip_install("httpx==0.28.1")
gpu_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg")
    .uv_pip_install("torch==2.6.0", "transformers==4.49.0", "numpy<2.3", "httpx==0.28.1")
    .env({"HF_HOME": "/cache/hf"})
)


# ----------------------------------------------------------------------------
# Supabase (REST, with the secret key; runs only inside Modal)
# ----------------------------------------------------------------------------

class Supabase:
    def __init__(self, url: str, key: str):
        import httpx

        self.url = url.rstrip("/")
        self.http = httpx.Client(timeout=60, headers={"apikey": key, "Authorization": f"Bearer {key}"})

    def waiting(self, limit: int = BATCH) -> list[dict]:
        """Recordings still without drafts (main chat, not rejected)."""
        r = self.http.get(
            f"{self.url}/rest/v1/recordings",
            params={
                "select": "id,audio_path,duration_s",
                "drafted_at": "is.null",
                "chat": "eq.main",
                "status": "eq.pending",
                "order": "created_at.asc",
                "limit": str(limit),
            },
        )
        r.raise_for_status()
        return r.json()

    def audio(self, path: str) -> bytes:
        r = self.http.get(f"{self.url}/storage/v1/object/recordings/{path}")
        r.raise_for_status()
        return r.content

    def save(self, rec_id: str, fields: dict) -> None:
        r = self.http.patch(
            f"{self.url}/rest/v1/recordings",
            params={"id": f"eq.{rec_id}"},
            json=fields,
            headers={"Prefer": "return=minimal"},
        )
        r.raise_for_status()


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def supabase_from_env() -> Supabase:
    return Supabase(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])


# ----------------------------------------------------------------------------
# Audio + CTC helpers (plain functions, easy to test without a GPU)
# ----------------------------------------------------------------------------

def decode_audio(data: bytes):
    """Any phone format (webm/opus, mp4/aac, wav) -> 16 kHz mono float32 via ffmpeg."""
    import numpy as np

    p = subprocess.run(
        ["ffmpeg", "-nostdin", "-loglevel", "error", "-i", "pipe:0", "-ac", "1", "-ar", str(SR), "-f", "f32le", "pipe:1"],
        input=data,
        capture_output=True,
        check=True,
    )
    return np.frombuffer(p.stdout, dtype=np.float32)


def words_with_confidence(ids, probs, id_to_token, blank_id: int, delimiter: str = "|"):
    """
    Greedy CTC decoding that also keeps a confidence per word.
    ids/probs: best token id and its probability for each audio frame.
    Returns (words, confidences) where confidence = mean probability of the
    frames that produced the word's letters.
    """
    words, confs = [], []
    cur, cur_p = [], []
    prev = None
    for i, p in zip(ids, probs):
        i = int(i)
        if i == prev:
            if i != blank_id and cur_p:
                cur_p.append(float(p))
            continue
        prev = i
        if i == blank_id:
            continue
        tok = id_to_token(i)
        if tok in (delimiter, " ", "<s>", "</s>", "<pad>", "<unk>") or tok is None:
            if tok == "<unk>":
                cur.append("?")
                cur_p.append(float(p))
                continue
            if cur:
                words.append("".join(cur))
                confs.append(sum(cur_p) / len(cur_p))
            cur, cur_p = [], []
            continue
        cur.append(tok)
        cur_p.append(float(p))
    if cur:
        words.append("".join(cur))
        confs.append(sum(cur_p) / len(cur_p))
    return words, confs


def draft_from(words: list[str], confs: list[float], label: str) -> dict:
    return {
        "text": " ".join(words),
        "unsure": [i for i, c in enumerate(confs) if c < UNSURE_BELOW],
        "model": label,
    }


# ----------------------------------------------------------------------------
# GPU worker: both models stay loaded while the container is warm
# ----------------------------------------------------------------------------

@app.cls(
    image=gpu_image,
    gpu="T4",
    cpu=4,
    memory=16384,          # two 1B models pass through RAM while loading
    secrets=[secret],
    volumes={"/cache": hf_cache},
    scaledown_window=60,   # shut down 1 minute after the last batch (saves credit)
    timeout=1800,
    max_containers=1,
)
class Drafter:
    @modal.enter()
    def load(self):
        import torch

        self.torch = torch
        self.models = {}
        for col, m in MODELS.items():
            try:
                self.models[col] = self._load_one(m)
                print(f"loaded {m['id']} -> {col}", flush=True)
            except Exception as e:  # one model failing must not stop the other
                print(f"SKIPPING {m['id']} ({col}): could not load: {e!r}", flush=True)
        if "ai_draft" not in self.models:
            raise RuntimeError("main model (A) did not load; see the log above")
        hf_cache.commit()   # keep downloaded weights for the next cold start

    def _load_one(self, m: dict):
        from transformers import AutoModelForCTC, AutoProcessor, AutoTokenizer, Wav2Vec2FeatureExtractor, Wav2Vec2Processor

        print(f"loading {m['id']} …", flush=True)
        if m["target_lang"]:
            # MMS base + language adapter. The "lm_head … newly initialized" warning is expected
            # here: transformers loads the base, then swaps in the "ful" adapter and its head.
            kw = {"target_lang": m["target_lang"], "ignore_mismatched_sizes": True}
            proc = AutoProcessor.from_pretrained(m["id"], **kw)
            model = AutoModelForCTC.from_pretrained(m["id"], **kw)
        else:
            try:
                proc = AutoProcessor.from_pretrained(m["id"])
            except OSError:
                # some fine-tuned repos ship only the tokenizer: the audio settings are the
                # standard MMS ones (16 kHz, normalised), so borrow them from the base model
                proc = Wav2Vec2Processor(
                    feature_extractor=Wav2Vec2FeatureExtractor.from_pretrained("facebook/mms-1b-all"),
                    tokenizer=AutoTokenizer.from_pretrained(m["id"]),
                )
            model = AutoModelForCTC.from_pretrained(m["id"])
        # same as notebook 03: load in fp32, then half precision on the GPU
        model = model.to("cuda").half().eval()
        gc.collect()
        return proc, model, m["label"]

    def transcribe(self, col: str, audio) -> dict:
        torch = self.torch
        proc, model, label = self.models[col]
        tok = proc.tokenizer
        blank = tok.pad_token_id
        words, confs = [], []
        step = CHUNK_S * SR
        for start in range(0, max(len(audio), 1), step):
            piece = audio[start : start + step]
            if len(piece) < SR // 10:   # skip tiny tail (< 0.1 s)
                continue
            inp = proc(piece, sampling_rate=SR, return_tensors="pt").input_values.to("cuda", torch.float16)
            with torch.inference_mode():
                logits = model(inp).logits[0].float()
            probs, ids = torch.softmax(logits, dim=-1).max(dim=-1)
            w, c = words_with_confidence(ids.tolist(), probs.tolist(), tok.convert_ids_to_tokens, blank, tok.word_delimiter_token or "|")
            words += w
            confs += c
        return draft_from(words, confs, label)

    @modal.method()
    def run(self, items: list[dict]) -> dict:
        db = supabase_from_env()
        done, failed = 0, 0
        for it in items:
            t = time.time()
            try:
                audio = decode_audio(db.audio(it["audio_path"]))
                fields = {col: self.transcribe(col, audio) for col in self.models}
                fields["drafted_at"] = now_iso()
                fields["draft_error"] = None
                db.save(it["id"], fields)
                done += 1
                print(f"{it['id']}: {len(audio) / SR:.1f}s audio in {time.time() - t:.1f}s")
            except Exception as e:  # one bad file must not stop the batch
                failed += 1
                print(f"{it['id']}: FAILED {e!r}")
                try:
                    db.save(it["id"], {"drafted_at": now_iso(), "draft_error": str(e)[:500]})
                except Exception:
                    pass
        return {"done": done, "failed": failed}


# ----------------------------------------------------------------------------
# Every 10 minutes: cheap CPU check, GPU only if there is work
# ----------------------------------------------------------------------------

@app.function(image=light, secrets=[secret], schedule=modal.Period(minutes=10), timeout=1900)
def check_for_new_recordings():
    items = supabase_from_env().waiting()
    if not items:
        print("nothing to draft")
        return {"done": 0, "failed": 0}
    print(f"{len(items)} recording(s) to draft")
    return Drafter().run.remote(items)


@app.local_entrypoint()
def main():
    """`modal run asr/modal_app.py`: draft whatever is waiting right now."""
    print(check_for_new_recordings.remote())
