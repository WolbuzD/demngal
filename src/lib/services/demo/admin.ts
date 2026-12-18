/**
 * Demo admin backend: mock speakers and recordings (made the same way on
 * every phone), plus the real recordings made in the contributor demo on
 * this phone. Demo login: config.demoAdminEmail / config.demoAdminPassword.
 */
import { demoSound } from "../../audio/demoSound";
import { config } from "../../config";
import { DRAFT_POOL } from "../../demo-data";
import { getAudio } from "../../idb";
import type {
  AdminBackend, AdminPrompt, AdminSettings, Draft, Overview, ReviewDecision, Speaker, Split, Submission,
} from "../../admin/types";
import type { Profile, Recording } from "../../types";
import { hash, ls, rng, sleep, words } from "../../util";
import { getPrompts, setPrompts } from "./promptStore";

const DB = "admin_db";
const AUTH = "admin_session";

interface Db {
  speakers: Speaker[];
  subs: Submission[];
  settings: AdminSettings;
}

function makeDraft(seed: string, n: number, model: string): Draft {
  const r = rng(hash(seed));
  const w: string[] = [];
  const unsure: number[] = [];
  for (let i = 0; i < n; i++) {
    w.push(DRAFT_POOL[(i + Math.floor(r() * 3)) % DRAFT_POOL.length]);
    if (r() < 0.3) unsure.push(i);
  }
  return { text: w.join(" "), unsure, model };
}

function wordCount(kind: string, r: () => number) {
  return kind === "word" ? 1 + Math.floor(r() * 2) : kind === "sentence" || kind === "read" || kind === "studio" ? 4 + Math.floor(r() * 3) : 9 + Math.floor(r() * 6);
}

/** Word-level edit distance, as a share of the draft's words. */
export function changedShare(draft: string, final: string): number {
  const A = words(draft);
  const B = words(final);
  if (!A.length) return B.length ? 1 : 0;
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
    prev = cur;
  }
  return Math.min(1, prev[B.length] / A.length);
}

function seed(): Db {
  const r = rng(42);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const NICKS = ["Mamadou_L", "Aissatou", "Ibrahima", "Mariama", "AlphaB", "Fatoumata", "Souleymane", "Kadiatou", "Oumar", "Hadja.K", "Boubacar", "Djenabou", "Saliou", "Binta", "Amadou_P", "Hawa"];
  const LIVE = ["GN", "GN", "GN", "GN", "GN", "GN", "GN", "GN", "GN", "SN", "FR", "US", "GN", "GN", "BE", "GN"];
  const splits: Split[] = ["train", "train", "train", "train", "train", "train", "train", "train", "dev", "test"];
  const speakers: Speaker[] = NICKS.map((nickname, i) => ({
    speakerId: "spk_" + Math.floor(r() * 0xffffffff).toString(16).padStart(8, "0"),
    nickname,
    countryLive: LIVE[i],
    countryGrew: "GN",
    gender: r() < 0.45 ? "woman" : "man",
    ageRange: pick(["18-24", "25-34", "25-34", "35-44", "35-44", "45-54", "55+"]),
    reads: i === 0 || i === 3 || i === 7 ? "pular" : pick(["pular", "other", "other", "none"]),
    roles: i === 0 || i === 3 ? ["expert"] : i === 7 ? ["studio"] : [],
    trusted: i === 0,
    split: splits[i % splits.length],
    createdAt: new Date(Date.now() - (30 - i) * 864e5).toISOString(),
    demo: true,
  }));

  const prompts = getPrompts();
  const main = prompts.filter((p) => p.audience === "everyone" && p.kind !== "read");
  const reads = prompts.filter((p) => p.kind === "read");
  const studio = prompts.filter((p) => p.kind === "studio");
  const subs: Submission[] = [];
  const now = Date.now();
  const mk = (i: number, p: AdminPrompt, s: Speaker, chat: "main" | "studio"): Submission => {
    const id = "sub_" + (1000 + i);
    const n = wordCount(p.kind, r);
    const dur = p.kind === "word" ? 1 + r() * 1.6 : p.kind === "picture" ? 7 + r() * 12 : p.kind === "story" ? 25 + r() * 40 : 2 + r() * 3.5;
    return {
      id,
      promptId: p.id,
      promptKind: p.kind,
      promptEn: p.en,
      promptFr: p.fr,
      promptPular: p.pular,
      shownLang: r() < 0.6 ? "fr" : "en",
      chat,
      speakerId: s.speakerId,
      durationSec: +dur.toFixed(2),
      createdAt: new Date(now - (90 - i) * 3.3e6).toISOString(),
      status: "pending",
      aiDraft: makeDraft(id, n, config.asrMainModel),
      secondDraft: makeDraft(id + "B", n, config.asrSecondModel),
      audioRef: { kind: "synthetic", seed: hash(id) },
    };
  };
  for (let i = 0; i < 56; i++) subs.push(mk(i, pick(main), speakers[Math.floor(r() * speakers.length)], "main"));
  reads.forEach((p, k) => subs.push(mk(60 + k, p, speakers[k % 2 === 0 ? 0 : 3], "main")));
  studio.forEach((p, k) => subs.push(mk(70 + k, p, speakers[7], "studio")));

  // decide most of the older ones so the dashboard has numbers
  subs.forEach((s, i) => {
    if (i > 44) return; // newest stay pending
    const x = r();
    const pular = (s.aiDraft.text.split(" ").map((w) => (r() < 0.18 ? "[Pular]" : w)) as string[]).join(" ");
    if (x < 0.7) {
      s.status = "approved";
      s.transcript = s.promptPular || pular;
      s.modelUsed = s.aiDraft.model;
      s.changedShare = changedShare(s.aiDraft.text, s.transcript);
      s.verifiedBy = "admin";
      if (s.promptKind === "word" || s.promptKind === "sentence") s.meaningCheck = r() < 0.85 ? "yes" : "partly";
    } else if (x < 0.8) {
      s.status = "speech_only";
      s.reason = "mismatch";
      s.transcript = pular;
      s.meaningCheck = "no";
      s.verifiedBy = "admin";
    } else if (x < 0.95) {
      s.status = "bin";
      s.reason = pick(["noise", "quiet", "clipped", "incomplete"]);
      s.deleteAt = new Date(now + (1 + Math.floor(r() * 6)) * 864e5).toISOString();
    } else {
      s.status = "archived";
      s.reason = "wrong_language";
    }
  });

  // two pending clips already checked by an expert in the Experts chat
  const pend = subs.filter((s) => s.status === "pending" && (s.promptKind === "sentence" || s.promptKind === "word"));
  if (pend[0]) pend[0].expert = { speakerId: speakers[0].speakerId, nickname: speakers[0].nickname, text: pend[0].aiDraft.text, meaningCheck: "yes", at: new Date(now - 36e5).toISOString() };
  if (pend[1]) {
    const w = words(pend[1].aiDraft.text);
    w[Math.min(1, w.length - 1)] = "[Pular]";
    pend[1].expert = { speakerId: speakers[3].speakerId, nickname: speakers[3].nickname, text: w.join(" "), meaningCheck: "partly", at: new Date(now - 18e5).toISOString() };
  }

  return {
    speakers,
    subs,
    settings: {
      asrMainModel: config.asrMainModel,
      asrSecondModel: config.asrSecondModel,
      dailyGoal: config.dailyGoal,
      inviteText:
        "Aidez à créer une IA qui parle pular ! Enregistrez votre voix sur Ɗemngal : https://demngalpular.com · Help build AI that speaks Pular! Record your voice on Ɗemngal.",
      splitFrozen: false,
      spotCheckShare: 0.15,
    },
  };
}

function load(): Db {
  let db = ls.get<Db | null>(DB, null);
  if (!db) {
    db = seed();
    ls.set(DB, db);
  }
  syncLocal(db);
  return db;
}
function save(db: Db) {
  ls.set(DB, db);
}

/** Add the people and recordings made in the contributor demo on this phone. */
function syncLocal(db: Db) {
  let keys: string[] = [];
  try {
    keys = Object.keys(localStorage).filter((k) => k.startsWith("dm_profile_"));
  } catch {
    return;
  }
  for (const k of keys) {
    const uidKey = k.slice("dm_profile_".length);
    const p = ls.get<Profile | null>("profile_" + uidKey, null);
    if (!p?.nickname) continue;
    let sp = db.speakers.find((s) => s.speakerId === p.speakerId);
    if (!sp) {
      sp = {
        speakerId: p.speakerId,
        nickname: p.nickname,
        countryLive: p.countryLive,
        countryGrew: p.countryGrew,
        gender: p.gender,
        ageRange: p.ageRange,
        reads: p.reads,
        roles: p.roles,
        trusted: false,
        split: db.settings.splitFrozen ? "train" : "train",
        createdAt: p.consentAt ?? new Date().toISOString(),
      };
      db.speakers.unshift(sp);
    } else {
      Object.assign(sp, { nickname: p.nickname, countryLive: p.countryLive, countryGrew: p.countryGrew, gender: p.gender, ageRange: p.ageRange, reads: p.reads, roles: p.roles });
    }
    const recs = ls.get<Recording[]>("recs_" + uidKey, []);
    const prompts = getPrompts();
    for (const rec of recs) {
      if (db.subs.some((s) => s.id === rec.id)) continue;
      const pr = prompts.find((x) => x.id === rec.promptId);
      const n = wordCount(rec.promptKind, rng(hash(rec.id)));
      db.subs.unshift({
        id: rec.id,
        promptId: rec.promptId,
        promptKind: rec.promptKind,
        promptEn: pr?.en ?? rec.promptText,
        promptFr: pr?.fr ?? rec.promptText,
        promptPular: pr?.pular,
        shownLang: p.uiLang,
        chat: rec.chat === "studio" ? "studio" : "main",
        speakerId: p.speakerId,
        durationSec: rec.durationSec,
        createdAt: rec.createdAt,
        status: "pending",
        aiDraft: makeDraft(rec.id, n, db.settings.asrMainModel),
        secondDraft: makeDraft(rec.id + "B", n, db.settings.asrSecondModel),
        audioRef: { kind: "local", key: "rec_" + rec.id },
      });
    }
  }
  // the contributor side shows ✓✓ blue once approved
  for (const k of keys) {
    const uidKey = k.slice("dm_profile_".length);
    const recs = ls.get<Recording[]>("recs_" + uidKey, []);
    let changed = false;
    for (const rec of recs) {
      const s = db.subs.find((x) => x.id === rec.id);
      const review = !s ? rec.review : s.status === "approved" || s.status === "speech_only" ? "approved" : s.status === "pending" ? "pending" : "rejected";
      if (review !== rec.review) {
        rec.review = review;
        changed = true;
      }
    }
    if (changed) ls.set("recs_" + uidKey, recs);
  }
  // drop binned recordings after 7 days
  const now = Date.now();
  db.subs = db.subs.filter((s) => !(s.status === "bin" && s.deleteAt && Date.parse(s.deleteAt) < now));
  save(db);
}

export const demoAdmin: AdminBackend = {
  async signIn(email, password) {
    await sleep(300);
    if (email.trim().toLowerCase() !== config.demoAdminEmail || password !== config.demoAdminPassword) throw new Error("bad_login");
    ls.set(AUTH, true);
  },
  async signOut() {
    ls.del(AUTH);
  },
  async isSignedIn() {
    return ls.get(AUTH, false);
  },

  async overview(): Promise<Overview> {
    const db = load();
    const ok = db.subs.filter((s) => s.status === "approved" || s.status === "speech_only");
    const asr = ok.filter((s) => s.chat === "main");
    const read = asr.filter((s) => s.promptKind === "read");
    const sum = (a: Submission[]) => a.reduce((t, s) => t + s.durationSec, 0);
    const changed = ok.filter((s) => typeof s.changedShare === "number");
    return {
      hoursApproved: sum(asr) / 3600,
      hoursPending: sum(db.subs.filter((s) => s.status === "pending")) / 3600,
      speakers: db.speakers.length,
      speakersWithApproved: new Set(asr.map((s) => s.speakerId)).size,
      pairsVerified: ok.filter((s) => s.status === "approved" && s.meaningCheck === "yes").length,
      ttsHours: sum(ok.filter((s) => s.chat === "studio")) / 3600,
      readShare: sum(asr) ? sum(read) / sum(asr) : 0,
      pending: db.subs.filter((s) => s.status === "pending").length,
      expertChecked: db.subs.filter((s) => s.status === "pending" && s.expert).length,
      aiChangedShare: changed.length ? changed.reduce((t, s) => t + (s.changedShare ?? 0), 0) / changed.length : null,
      bin: db.subs.filter((s) => s.status === "bin").length,
    };
  },

  async listSubmissions() {
    return load().subs.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async getSubmissionAudio(s) {
    if (s.audioRef.kind === "local") return getAudio(s.audioRef.key);
    return demoSound(s.audioRef.seed, Math.min(s.durationSec, 60)).blob;
  },

  async decide(id, d: ReviewDecision) {
    const db = load();
    const s = db.subs.find((x) => x.id === id);
    if (!s) throw new Error("not_found");
    if (d.action === "approve") {
      const text = (d.transcript ?? "").trim();
      if (!text) throw new Error("transcript_required");
      const meaningNo = d.meaningCheck === "no";
      s.status = meaningNo ? "speech_only" : "approved";
      s.reason = meaningNo ? "mismatch" : undefined;
      s.transcript = text;
      s.meaningCheck = d.meaningCheck;
      s.modelUsed = d.modelUsed || s.aiDraft.model;
      s.changedShare = changedShare(s.modelUsed === s.secondDraft.model ? s.secondDraft.text : s.aiDraft.text, text);
      s.verifiedBy = "admin";
      s.sendToStudio = !!d.sendToStudio;
      s.deleteAt = undefined;
    } else {
      const r = d.reason ?? "other";
      s.reason = r;
      if (r === "mismatch") {
        // clear Pular, wrong answer: keep for speech only (needs a transcript)
        s.status = "speech_only";
        s.transcript = (d.transcript ?? "").trim() || undefined;
        s.meaningCheck = "no";
      } else if (r === "wrong_language") {
        s.status = "archived";
      } else {
        s.status = "bin";
        s.deleteAt = new Date(Date.now() + 7 * 864e5).toISOString();
      }
    }
    save(db);
    syncLocal(db);
    return s;
  },

  async undoBin(id) {
    const db = load();
    const s = db.subs.find((x) => x.id === id);
    if (!s) throw new Error("not_found");
    s.status = "pending";
    s.reason = undefined;
    s.deleteAt = undefined;
    save(db);
    syncLocal(db);
    return s;
  },

  async listPrompts() {
    const db = load();
    const counts = new Map<string, number>();
    db.subs.forEach((s) => counts.set(s.promptId, (counts.get(s.promptId) ?? 0) + 1));
    return getPrompts().map((p) => ({ ...p, uses: counts.get(p.id) ?? 0 }));
  },

  async savePrompt(p, editId) {
    const list = getPrompts();
    const db = load();
    const used = editId ? db.subs.some((s) => s.promptId === editId) : false;
    const prefix = { word: "w", sentence: "s", picture: "p", story: "t", read: "r", studio: "v" }[p.kind] ?? "x";
    const nextId = () => {
      let n = list.filter((x) => x.id.startsWith(prefix)).length + 1;
      while (list.some((x) => x.id === prefix + String(n).padStart(3, "0"))) n++;
      return prefix + String(n).padStart(3, "0");
    };
    const clean: AdminPrompt = {
      id: "",
      kind: p.kind,
      en: p.en.trim(),
      fr: p.fr.trim(),
      pular: p.audience === "studio" || p.kind === "read" ? p.pular?.trim() || undefined : undefined,
      topic: p.topic.trim() || "everyday",
      scene: p.scene,
      audience: p.audience,
      active: p.active ?? true,
      uses: 0,
      // text changed: old audio no longer matches
      audioState: { en: "missing", fr: "missing" },
    };
    if (editId) {
      const old = list.find((x) => x.id === editId);
      if (!old) throw new Error("not_found");
      if (used) {
        // keep the old prompt for the recordings that answered it; new version gets id-v2, id-v3…
        const base = editId.replace(/-v\d+$/, "");
        let v = 2;
        while (list.some((x) => x.id === `${base}-v${v}`)) v++;
        clean.id = `${base}-v${v}`;
        old.replacedBy = clean.id;
        old.active = false;
        list.push(clean);
      } else {
        clean.id = editId;
        clean.audioState = old.en === clean.en && old.fr === clean.fr ? old.audioState : clean.audioState;
        list[list.indexOf(old)] = clean;
      }
    } else {
      clean.id = nextId();
      list.push(clean);
    }
    setPrompts(list);
    return clean;
  },

  async setPromptActive(id, active) {
    setPrompts(getPrompts().map((p) => (p.id === id ? { ...p, active } : p)));
  },

  async generatePromptAudio(id) {
    // Real app: a server route calls Google Cloud TTS (key stays on the server), stores fr.mp3 + en.mp3
    // next to the prompt, and the Listen button plays them. Demo: just marks them as made.
    await sleep(600);
    const list = getPrompts();
    const p = list.find((x) => x.id === id);
    if (!p) throw new Error("not_found");
    p.audioState = { en: p.audioState.en === "human" ? "human" : "tts", fr: p.audioState.fr === "human" ? "human" : "tts" };
    setPrompts(list);
    return p;
  },

  async listSpeakers() {
    return load().speakers;
  },

  async updateSpeaker(id, patch) {
    const db = load();
    const sp = db.speakers.find((s) => s.speakerId === id);
    if (!sp) throw new Error("not_found");
    Object.assign(sp, patch);
    if (!sp.roles.includes("expert")) sp.trusted = false;
    save(db);
    // demo: push role changes to the matching contributor profile on this phone
    if (patch.roles) {
      try {
        for (const k of Object.keys(localStorage).filter((x) => x.startsWith("dm_profile_"))) {
          const key = k.slice(3);
          const p = ls.get<Profile | null>(key, null);
          if (p?.speakerId === id) ls.set(key, { ...p, roles: patch.roles });
        }
      } catch {
        /* ignore */
      }
    }
    return sp;
  },

  async getSettings() {
    return load().settings;
  },

  async saveSettings(patch) {
    const db = load();
    db.settings = { ...db.settings, ...patch };
    save(db);
    return db.settings;
  },
};
