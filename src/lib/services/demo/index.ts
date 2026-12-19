/**
 * Demo backend: no server, no keys. Everything is kept in this browser
 * (localStorage + IndexedDB). Login code is always config.demoCode.
 */
import { config } from "../../config";
import { DEMO_PROMPTS, DRAFT_POOL } from "../../demo-data";
import { activePrompts } from "./promptStore";
import { deleteAudio, getAudio, putAudio } from "../../idb";
import type { ChatId, ExpertTask, Profile, Prompt, Recording, Session, StudioAgainReason } from "../../types";
import { hash, ls, rng, sleep, uid } from "../../util";
import { demoSound } from "../../audio/demoSound";
import type { Backend, PromptFilter } from "../types";

const TAKEN_NICKS = ["aissatou", "mamadou_l", "ibrahima", "mariama", "alphab", "fatoumata"];

const sessionKey = "session";
const usersKey = "users"; // contact -> userId
const profileKey = (u: string) => "profile_" + u;
const recsKey = (u: string) => "recs_" + u;
const doneKey = (u: string, chat: ChatId) => "done_" + chat + "_" + u;
/** Studio lines the admin sent back to this person (demo: same phone). Read by the demo admin too. */
export const againKey = (u: string) => "studio_again_" + u;

function currentUser(): Session {
  const s = ls.get<Session | null>(sessionKey, null);
  if (!s) throw new Error("not_logged_in");
  return s;
}

function weakNet(): boolean {
  return ls.get("weakNet", false);
}

/** Which prompt kinds a person gets, based on their reading answer. */
function kindsFor(filter: PromptFilter, p: Profile): Prompt["kind"][] {
  if (filter !== "mix") return [filter];
  if (p.reads === "none") return ["picture", "word", "sentence", "picture"];
  const base: Prompt["kind"][] = ["word", "sentence", "picture", "word", "sentence", "story"];
  if (p.reads === "pular") base.push("read");
  return base;
}

export const demoBackend: Backend = {
  async sendCode() {
    await sleep(600);
    if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("offline");
  },

  async verifyCode(method, contact, code) {
    await sleep(400);
    if (code !== config.demoCode) throw new Error("wrong_code");
    const users = ls.get<Record<string, string>>(usersKey, {});
    const key = method + ":" + contact.toLowerCase();
    if (!users[key]) {
      users[key] = uid();
      ls.set(usersKey, users);
    }
    const s: Session = { userId: users[key], method, contact };
    ls.set(sessionKey, s);
    return s;
  },

  async getSession() {
    return ls.get<Session | null>(sessionKey, null);
  },

  async signOut() {
    ls.del(sessionKey);
  },

  async getProfile() {
    const s = ls.get<Session | null>(sessionKey, null);
    if (!s) return null;
    return ls.get<Profile | null>(profileKey(s.userId), null);
  },

  async saveProfile(patch) {
    const s = currentUser();
    const cur = ls.get<Profile | null>(profileKey(s.userId), null);
    const next: Profile = {
      speakerId: "spk_" + (hash(s.userId) >>> 0).toString(16).padStart(8, "0"),
      nickname: "",
      countryLive: "",
      countryGrew: "",
      gender: "no_say",
      ageRange: "25-34",
      reads: "other",
      uiLang: "fr",
      roles: [],
      consentAt: null,
      studioConsentAt: null,
      ...(cur ?? {}),
      ...patch,
    };
    ls.set(profileKey(s.userId), next);
    return next;
  },

  async isNicknameFree(nickname) {
    await sleep(250);
    const s = ls.get<Session | null>(sessionKey, null);
    const mine = s ? ls.get<Profile | null>(profileKey(s.userId), null)?.nickname : null;
    const n = nickname.trim().toLowerCase();
    if (mine && mine.toLowerCase() === n) return true;
    return !TAKEN_NICKS.includes(n);
  },

  async nextPrompt(chat, filter, profile, skipIds) {
    const s = currentUser();
    const done = new Set([...ls.get<string[]>(doneKey(s.userId, chat), []), ...skipIds]);
    if (chat === "studio") {
      // lines the admin sent back ("record it again") come first, with a friendly note
      const again = ls.get<Record<string, StudioAgainReason>>(againKey(s.userId), {});
      const pool = activePrompts("studio").filter((p) => !done.has(p.id));
      const back = pool.find((p) => again[p.id]);
      return back ? { ...back, again: again[back.id] } : (pool[0] ?? null);
    }
    const pool = activePrompts("everyone");
    const kinds = kindsFor(filter, profile);
    // rotate through kinds so "Mix" feels varied
    const n = done.size;
    for (let i = 0; i < kinds.length; i++) {
      const kind = kinds[(n + i) % kinds.length];
      const p = pool.find((x) => x.kind === kind && !done.has(x.id));
      if (p) return p;
    }
    return null;
  },

  async markPromptDone(chat, promptId) {
    const s = currentUser();
    const k = doneKey(s.userId, chat);
    const done = ls.get<string[]>(k, []);
    if (!done.includes(promptId)) ls.set(k, [...done, promptId]);
    const again = ls.get<Record<string, StudioAgainReason>>(againKey(s.userId), {});
    if (chat === "studio" && again[promptId]) {
      delete again[promptId];
      ls.set(againKey(s.userId), again);
    }
  },

  async uploadRecording(rec, audio, onProgress) {
    const s = currentUser();
    // fake a progress bar
    for (let i = 1; i <= 5; i++) {
      await sleep(150);
      if (!navigator.onLine || (weakNet() && i === 3 && Math.random() < 0.4)) throw new Error("network");
      onProgress(i / 5);
    }
    await putAudio("rec_" + rec.id, audio);
    const list = ls.get<Recording[]>(recsKey(s.userId), []);
    ls.set(recsKey(s.userId), [...list.filter((r) => r.id !== rec.id), { ...rec, upload: "sent" }]);
  },

  async listRecordings() {
    const s = ls.get<Session | null>(sessionKey, null);
    if (!s) return [];
    return ls.get<Recording[]>(recsKey(s.userId), []);
  },

  async getRecordingAudio(id) {
    return getAudio("rec_" + id);
  },

  async deleteRecording(id) {
    const s = currentUser();
    ls.set(recsKey(s.userId), ls.get<Recording[]>(recsKey(s.userId), []).filter((r) => r.id !== id));
    await deleteAudio("rec_" + id);
  },

  async nextExpertTask(doneIds) {
    const done = new Set(doneIds);
    // 3 transcribe tasks first (main job), then translation tasks
    for (let i = 1; i <= 3; i++) {
      const id = "c00" + i;
      if (done.has(id)) continue;
      const r = rng(hash(id));
      const n = 4 + Math.floor(r() * 4);
      const w: string[] = [];
      const unsure: number[] = [];
      for (let j = 0; j < n; j++) {
        w.push(DRAFT_POOL[(j + Math.floor(r() * 3)) % DRAFT_POOL.length]);
        if (r() < 0.3) unsure.push(j);
      }
      const w2 = w.map((x, j) => (r() < 0.35 ? DRAFT_POOL[(j * 7 + 3) % DRAFT_POOL.length] : x));
      // demo: two sentence recordings, then one picture description (no meaning check for pictures)
      const prompt = i === 3 ? DEMO_PROMPTS.filter((p) => p.kind === "picture")[0] : DEMO_PROMPTS.filter((p) => p.kind === "sentence")[i];
      return {
        type: "transcribe",
        id,
        durationSec: 2 + r() * 3,
        promptText: prompt.fr,
        promptKind: prompt.kind as "sentence" | "picture",
        mainDraft: { text: w.join(" "), unsure, model: config.asrMainModel },
        secondDraft: { text: w2.join(" "), model: config.asrSecondModel },
      } satisfies ExpertTask;
    }
    const t = activePrompts("experts").find((x) => !done.has(x.id) && (x.kind === "sentence" || x.kind === "story"));
    return t ? { type: "translate", id: t.id, size: t.kind === "story" ? "story" : "sentence", en: t.en, fr: t.fr } : null;
  },

  async getTaskAudio(taskId) {
    return demoSound(hash(taskId), 2.5).blob;
  },

  async submitExpertTask(taskId, result) {
    // real app: saved on the transcript row (text, model used, meaning_check) for the admin to confirm
    const s = currentUser();
    const k = "expert_results_" + s.userId;
    ls.set(k, { ...ls.get<Record<string, unknown>>(k, {}), [taskId]: { ...result, at: new Date().toISOString() } });
    await sleep(300);
  },

  async expertDoneSince(since) {
    const s = currentUser();
    const done = Object.values(ls.get<Record<string, { at?: string }>>("expert_results_" + s.userId, {}));
    return done.filter((r) => r.at && Date.parse(r.at) >= since.getTime()).length;
  },

  async sendDeleteCode() {
    await sleep(500);
  },

  async deleteAccount(code) {
    await sleep(400);
    if (code !== config.demoCode) throw new Error("wrong_code");
    const s = currentUser();
    // personal info goes; recordings stay (anonymised under the spk_ id in the real app)
    ls.del(profileKey(s.userId));
    const users = ls.get<Record<string, string>>(usersKey, {});
    for (const k of Object.keys(users)) if (users[k] === s.userId) delete users[k];
    ls.set(usersKey, users);
    ls.del(sessionKey);
  },
};
