"use client";
/*
 * A2 Review: listen (0.75x), check the transcript box (Expert's text if there
 * is one, else the AI draft), meaning check for words/sentences, then approve
 * or reject with a reason. Approved main-chat recordings can be sent to Studio.
 */
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Search, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Badge, H1, Panel, Toggle } from "@/components/admin/ui";
import { TranscriptBox } from "@/components/TranscriptBox";
import type { RejectReason, Speaker, SubStatus, Submission } from "@/lib/admin/types";
import { adminBackend } from "@/lib/services/admin";
import type { MeaningCheck } from "@/lib/types";
import { fmtTime } from "@/lib/util";

type Filter = "pending" | "expert" | "approved" | "speech_only" | "bin" | "archived" | "all";
const FILTERS: [Filter, string][] = [
  ["pending", "Waiting"],
  ["expert", "Expert-checked"],
  ["approved", "Approved"],
  ["speech_only", "Speech only"],
  ["bin", "Bin"],
  ["archived", "Archived"],
  ["all", "All"],
];

const UNUSABLE: [RejectReason, string][] = [
  ["noise", "Background noise"],
  ["quiet", "Too quiet"],
  ["clipped", "Distorted / too loud"],
  ["incomplete", "Cut off or incomplete"],
  ["other", "Other problem"],
];

export default function ReviewPage() {
  const [subs, setSubs] = useState<Submission[]>([]);
  const [speakers, setSpeakers] = useState<Record<string, Speaker>>({});
  const [filter, setFilter] = useState<Filter>("pending");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const [s, sp] = await Promise.all([adminBackend.listSubmissions(), adminBackend.listSpeakers()]);
    setSubs(s);
    setSpeakers(Object.fromEntries(sp.map((x) => [x.speakerId, x])));
  }, []);

  useEffect(() => {
    const f = new URLSearchParams(window.location.search).get("f") as Filter | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the ?f= filter once
    if (f && FILTERS.some(([k]) => k === f)) setFilter(f);
    void reload();
  }, [reload]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return subs.filter((s) => {
      if (filter === "expert" ? !(s.status === "pending" && s.expert) : filter !== "all" && s.status !== filter) return false;
      if (!needle) return true;
      const sp = speakers[s.speakerId];
      return [s.promptEn, s.promptFr, s.transcript, sp?.nickname, s.speakerId, s.id].some((x) => x?.toLowerCase().includes(needle));
    });
  }, [subs, filter, q, speakers]);

  const idx = list.findIndex((s) => s.id === openId);
  const current = idx >= 0 ? list[idx] : subs.find((s) => s.id === openId) ?? null;

  const afterDecision = async (s: Submission) => {
    await reload();
    // move on to the next one in the same list
    const next = list[idx + 1] ?? list[idx - 1];
    setOpenId(next && next.id !== s.id ? next.id : null);
  };

  return (
    <div className="md:flex md:gap-4">
      <div className="min-w-0 md:w-[42%] md:max-w-md">
        <H1 sub="Tap a recording to review it.">Review</H1>
        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
          {FILTERS.map(([k, l]) => {
            const n = k === "all" ? subs.length : k === "expert" ? subs.filter((s) => s.status === "pending" && s.expert).length : subs.filter((s) => s.status === k).length;
            return (
              <button
                key={k}
                onClick={() => setFilter(k)}
                aria-pressed={filter === k}
                className={`min-h-9 shrink-0 rounded-full px-3 text-[13.5px] font-semibold ${filter === k ? "bg-green text-white" : "bg-white text-ink border border-line"}`}
              >
                {l} <span className="opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
        <label className="relative mb-2 block">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="field pl-9!" placeholder="Search prompt, nickname, transcript…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {list.length === 0 && <li className="p-4 text-muted">Nothing here.</li>}
          {list.map((s) => (
            <li key={s.id}>
              <button onClick={() => setOpenId(s.id)} className={`block w-full px-3 py-2.5 text-left ${s.id === openId ? "bg-cream" : "hover:bg-[#faf8f2]"}`}>
                <span className="flex items-center gap-2">
                  <Badge>{s.promptKind}</Badge>
                  <StatusBadge s={s} />
                  <span className="ml-auto text-[12px] text-muted">{fmtTime(s.durationSec)}</span>
                </span>
                <span className="mt-1 block truncate text-[14.5px]">{s.promptPular || (s.shownLang === "fr" ? s.promptFr : s.promptEn)}</span>
                <span className="block text-[12px] text-muted">
                  {speakers[s.speakerId]?.nickname ?? s.speakerId} · {new Date(s.createdAt).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {current && (
        <div className="fixed inset-0 z-40 overflow-y-auto bg-[#f6f4ee] p-3 md:static md:z-auto md:flex-1 md:bg-transparent md:p-0">
          <Detail
            key={`${current.id}-${current.status}-${current.transcript ?? ""}`}
            s={current}
            speaker={speakers[current.speakerId]}
            onClose={() => setOpenId(null)}
            onPrev={idx > 0 ? () => setOpenId(list[idx - 1].id) : undefined}
            onNext={idx >= 0 && idx < list.length - 1 ? () => setOpenId(list[idx + 1].id) : undefined}
            onDone={afterDecision}
            onChanged={reload}
          />
        </div>
      )}
    </div>
  );
}

function StatusBadge({ s }: { s: Submission }) {
  const map: Record<SubStatus, [Parameters<typeof Badge>[0]["tone"], string]> = {
    pending: s.chat === "studio" ? ["amber", "Studio · not checked"] : s.expert ? ["blue", "Expert checked"] : ["amber", "AI draft · not checked"],
    approved: ["green", s.verifiedBy === "trusted_expert" ? "Approved · trusted Expert" : "Verified by admin"],
    speech_only: ["green", "Speech only"],
    bin: ["red", "Bin"],
    archived: ["grey", "Archived"],
  };
  const [tone, label] = map[s.status];
  return <Badge tone={tone}>{label}</Badge>;
}

function Detail({
  s,
  speaker,
  onClose,
  onPrev,
  onNext,
  onDone,
  onChanged,
}: {
  s: Submission;
  speaker?: Speaker;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onDone: (s: Submission) => void;
  onChanged: () => void;
}) {
  const wordish = s.promptKind === "word" || s.promptKind === "sentence";
  const start = s.transcript ?? s.expert?.text ?? s.promptPular ?? s.aiDraft.text;
  const [typed, setText] = useState(start);
  const text = typed;
  const [model, setModel] = useState(s.modelUsed ?? s.aiDraft.model);
  const [meaning, setMeaning] = useState<MeaningCheck | undefined>(s.meaningCheck ?? s.expert?.meaningCheck);
  const [otherLang, setOtherLang] = useState(false);
  const [showAi, setShowAi] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [studio, setStudio] = useState(!!s.sendToStudio);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const decided = s.status !== "pending";
  const verified = !!s.transcript;
  const verifiedNote = s.verifiedBy === "trusted_expert" ? `Approved · trusted Expert ${s.expert?.nickname ?? ""}`.trim() : "Verified by admin";

  const lang = otherLang ? (s.shownLang === "fr" ? "en" : "fr") : s.shownLang;
  const promptText = lang === "fr" ? s.promptFr : s.promptEn;

  const approve = async () => {
    setErr("");
    // Studio: nothing to type, the transcript is the line they were asked to read
    const text = s.chat === "studio" ? (s.promptPular ?? "") : typed;
    if (!text.trim()) return setErr("Write the Pular transcript before approving.");
    if (wordish && !meaning) return setErr("Answer the meaning check first.");
    setBusy(true);
    const r = await adminBackend.decide(s.id, { action: "approve", transcript: text, meaningCheck: wordish ? meaning : undefined, modelUsed: model, sendToStudio: studio });
    onDone(r);
  };
  const [again, setAgain] = useState(true);
  const reject = async (reason: RejectReason, recordAgain?: boolean) => {
    setErr("");
    if (reason === "mismatch" && !text.trim()) return setErr("Speech-only recordings still need the Pular transcript.");
    setBusy(true);
    const r = await adminBackend.decide(s.id, { action: "reject", reason, transcript: text, again: recordAgain });
    onDone(r);
  };

  return (
    <Panel className="space-y-4">
      <div className="flex items-center gap-1">
        <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-cream md:hidden" aria-label="Close">
          <X />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge>{s.promptKind}</Badge>
            {s.chat === "studio" && <Badge tone="blue">Studio</Badge>}
            <StatusBadge s={s} />
          </div>
          <p className="mt-1 text-[12.5px] text-muted">
            {speaker?.nickname ?? "?"} · <code>{s.speakerId}</code> · {speaker?.split ?? "?"} · {new Date(s.createdAt).toLocaleString("en-GB")}
          </p>
        </div>
        <button disabled={!onPrev} onClick={onPrev} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-cream disabled:opacity-30" aria-label="Previous">
          <ChevronLeft />
        </button>
        <button disabled={!onNext} onClick={onNext} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-cream disabled:opacity-30" aria-label="Next">
          <ChevronRight />
        </button>
      </div>

      <SlowPlayer s={s} />

      <div className="rounded-xl bg-cream px-3 py-2">
        <p className="text-[12px] text-muted">
          {s.promptPular ? "Pular text they read" : `Prompt they saw (${lang.toUpperCase()})`}
          {!s.promptPular && (
            <button className="ml-2 font-semibold text-green underline" onClick={() => setOtherLang((x) => !x)}>
              show {lang === "fr" ? "EN" : "FR"}
            </button>
          )}
        </p>
        <p className="text-[16px] font-medium">{s.promptPular ?? promptText}</p>
      </div>

      {s.status === "bin" ? (
        <div className="space-y-2">
          <p className="text-[14px]">
            Rejected as <b>{s.reason}</b>. Deleted on {s.deleteAt ? new Date(s.deleteAt).toLocaleDateString("en-GB") : "?"}.
          </p>
          <button
            className="btn btn-outline"
            onClick={async () => {
              await adminBackend.undoBin(s.id);
              onChanged();
            }}
          >
            <RotateCcw size={16} /> Restore to review
          </button>
        </div>
      ) : (
        <>
          {s.chat === "studio" ? (
            <p className="text-[13.5px] text-muted">Listen and check they read the line above exactly. Approve saves this line as the text of the recording.</p>
          ) : (
          <div>
            <TranscriptBox
              value={text}
              onChange={(v) => {
                setText(v);
                setErr("");
              }}
              main={
                verified
                  ? { text: s.transcript ?? "", unsure: [], model: verifiedNote }
                  : s.expert
                    ? { text: s.expert.text, unsure: [], model: "Expert " + s.expert.nickname }
                    : s.aiDraft
              }
              second={verified ? undefined : s.expert ? s.aiDraft : s.secondDraft}
              footer={verified ? `${verifiedNote} · edit and press Save to change it` : undefined}
              onModel={setModel}
              label={
                verified ? (
                  <Badge tone="green">{s.status === "speech_only" ? "Verified text · speech only" : "Verified text"}</Badge>
                ) : s.expert ? (
                  <Badge tone="blue">Expert {s.expert.nickname}&apos;s text · waiting for your OK</Badge>
                ) : undefined
              }
            />
            {(s.expert || verified) && (
              <button className="mt-1 text-[13px] font-semibold text-green underline" onClick={() => setShowAi((x) => !x)}>
                {showAi ? "Hide" : "Show"} AI draft
              </button>
            )}
            {showAi && <p className="mt-1 rounded-lg bg-[#faf8f2] px-3 py-2 text-[14px] text-muted">{s.aiDraft.text}</p>}
          </div>
          )}

          {wordish && (
            <div>
              <p className="mb-1.5 text-[14px] font-medium">
                Does the Pular mean the prompt?
                {s.expert?.meaningCheck && <span className="ml-1 text-muted">(Expert said: {s.expert.meaningCheck})</span>}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ["yes", "✅ Yes"],
                    ["partly", "🟡 Partly"],
                    ["no", "❌ No"],
                  ] as [MeaningCheck, string][]
                ).map(([k, l]) => (
                  <button key={k} aria-pressed={meaning === k} onClick={() => setMeaning(k)} className="opt text-center font-semibold">
                    {l}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[12.5px] text-muted">Yes = translation pair + speech. Partly = pair, flagged. No = speech only, not a translation pair.</p>
            </div>
          )}

          {s.chat === "main" && (
            <label className="flex items-center gap-3">
              <Toggle on={studio} onChange={setStudio} label="Send to Studio" />
              <span className="text-[14px]">
                ⭐ Send to Studio
                <span className="block text-[12.5px] text-muted">
                  {decided && s.sendToStudio && (s.status === "approved" || s.status === "speech_only")
                    ? "In the Studio chat now. Turn off and save to remove it."
                    : "When you approve, this Pular text becomes a line in the Studio chat for voice talents to read."}
                </span>
              </span>
            </label>
          )}

          {err && <p className="text-[14px] font-medium text-flag-red">{err}</p>}

          {!rejecting ? (
            <div className="flex gap-2">
              <button className="btn btn-outline flex-1" disabled={busy} onClick={() => setRejecting(true)}>
                Reject…
              </button>
              <button className="btn btn-primary flex-[1.4]" disabled={busy} onClick={approve}>
                {decided ? "Save changes" : s.expert && text === s.expert.text ? "Approve Expert's text" : "Approve"}
              </button>
            </div>
          ) : s.chat === "studio" ? (
            <div className="space-y-2 rounded-xl border border-line p-3">
              <p className="font-semibold">Why can&apos;t we use this Studio line?</p>
              <p className="text-[12.5px] text-muted">The recording goes to the bin (deleted after 7 days, you can restore it).</p>
              <button className="opt w-full" disabled={busy} onClick={() => reject("noise", true)}>
                <b>Noisy / bad sound</b>
                <span className="block text-[12.5px] text-muted">The line goes back to them: &quot;try again in a quieter place&quot;.</span>
              </button>
              <button className="opt w-full" disabled={busy} onClick={() => reject("misread", true)}>
                <b>Misread the line</b>
                <span className="block text-[12.5px] text-muted">The line goes back to them: &quot;read it exactly as written&quot;.</span>
              </button>
              <button className="opt w-full" disabled={busy} onClick={() => reject("wrong_language", false)}>
                <b>Wrong language / unusable</b>
                <span className="block text-[12.5px] text-muted">Not sent back.</span>
              </button>
              <div className="rounded-xl border border-line p-2.5">
                <label className="flex items-center gap-3">
                  <Toggle on={again} onChange={setAgain} label="Let them record it again" />
                  <span className="text-[14px]">Let them record it again</span>
                </label>
                <button className="btn btn-outline mt-2 min-h-10 w-full" disabled={busy} onClick={() => reject("other", again)}>
                  Other problem
                </button>
              </div>
              <button className="btn btn-ghost" onClick={() => setRejecting(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl border border-line p-3">
              <p className="font-semibold">Why can&apos;t we use it?</p>
              <p className="text-[12.5px] text-muted">Unusable → bin, deleted after 7 days (you can restore it).</p>
              <div className="flex flex-wrap gap-1.5">
                {UNUSABLE.map(([k, l]) => (
                  <button key={k} className="btn btn-outline min-h-10 px-3 text-[13.5px]" disabled={busy} onClick={() => reject(k)}>
                    {l}
                  </button>
                ))}
              </div>
              <button className="opt w-full" disabled={busy} onClick={() => reject("mismatch")}>
                <b>Clear Pular, but not what was asked</b>
                <span className="block text-[12.5px] text-muted">Kept for speech only, not a translation pair. Needs the transcript above.</span>
              </button>
              <button className="opt w-full" disabled={busy} onClick={() => reject("wrong_language")}>
                <b>Wrong language or another Fula variety</b>
                <span className="block text-[12.5px] text-muted">Archived and flagged, not used for training.</span>
              </button>
              <button className="btn btn-ghost" onClick={() => setRejecting(false)}>
                Cancel
              </button>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

/** Player with a 0.75x speed option (easier to transcribe). */
function SlowPlayer({ s }: { s: Submission }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(0.75);
  const [t, setT] = useState(0);

  useEffect(
    () => () => {
      audio.current?.pause();
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );

  const toggle = async () => {
    if (!audio.current) {
      const a = new Audio();
      audio.current = a;
      a.addEventListener("timeupdate", () => setT(a.currentTime));
      a.addEventListener("ended", () => setPlaying(false));
      a.addEventListener("pause", () => setPlaying(false));
      a.addEventListener("play", () => setPlaying(true));
      const src = await adminBackend.getSubmissionAudio(s);
      if (!src) return;
      if (typeof src === "string") a.src = src;
      else {
        url.current = URL.createObjectURL(src);
        a.src = url.current;
      }
    }
    const a = audio.current;
    a.playbackRate = rate;
    if (a.paused) await a.play().catch(() => undefined);
    else a.pause();
  };

  return (
    <div className="flex items-center gap-3 rounded-xl bg-[#d9f2e3] px-3 py-2">
      <button onClick={toggle} className="flex h-12 w-12 items-center justify-center rounded-full bg-green text-white" aria-label={playing ? "Pause" : "Play"}>
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" className="ml-0.5" />}
      </button>
      <div className="flex-1">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/70">
          <div className="h-full bg-green" style={{ width: Math.min(100, (t / Math.max(0.1, s.durationSec)) * 100) + "%" }} />
        </div>
        <p className="mt-1 text-[12px] text-muted">
          {fmtTime(t)} / {fmtTime(s.durationSec)}
        </p>
      </div>
      <div className="flex gap-1">
        {[0.75, 1].map((r) => (
          <button
            key={r}
            aria-pressed={rate === r}
            onClick={() => {
              setRate(r);
              if (audio.current) audio.current.playbackRate = r;
            }}
            className={`min-h-9 rounded-full px-2.5 text-[13px] font-semibold ${rate === r ? "bg-green text-white" : "bg-white"}`}
          >
            {r}×
          </button>
        ))}
      </div>
    </div>
  );
}
