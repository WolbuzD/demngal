/**
 * Supabase backend for the contributor app (NEXT_PUBLIC_BACKEND=supabase).
 * Same methods as the demo backend; the screens don't know which one runs.
 *
 * Login: one-time code by email (Supabase Auth + Resend SMTP) or WhatsApp
 * (Supabase Auth phone login through Twilio). Phone numbers and emails stay
 * inside Supabase Auth only.
 */
import { config } from "../../config";
import { must, supabase } from "../../supabase/client";
import type { ChatId, ExpertTask, LoginMethod, Profile, Prompt, Session, StudioAgainReason } from "../../types";
import type { Backend, PromptFilter } from "../types";
import { profilePatch, toProfile, toPrompt, toRecording, type DraftJson, type PromptRow, type RecordingRow, type SpeakerRow } from "./rows";

const sb = () => supabase();

/** Cached copy of my speaker row (speaker id, UI language) for uploads. */
let me: SpeakerRow | null = null;
/** Audio path of each Experts transcribe task handed out, for getTaskAudio. */
const taskAudio = new Map<string, string>();
/** Translate task ids handed out (so submit knows which kind it is). */
const translateIds = new Set<string>();

function otpTarget(method: LoginMethod, contact: string) {
  return method === "email" ? { email: contact.trim().toLowerCase() } : { phone: contact.replace(/[^\d+]/g, "") };
}

async function sessionNow(): Promise<Session | null> {
  const { data } = await sb().auth.getSession();
  const u = data.session?.user;
  if (!u) return null;
  return { userId: u.id, method: u.phone ? "whatsapp" : "email", contact: u.phone ? "+" + u.phone.replace(/^\+/, "") : (u.email ?? "") };
}

async function mySpeaker(): Promise<SpeakerRow> {
  if (me) return me;
  me = must(await sb().rpc("ensure_my_speaker")) as SpeakerRow;
  return me;
}

function kindsFor(filter: PromptFilter, p: Profile): Prompt["kind"][] {
  if (filter !== "mix") return [filter];
  if (p.reads === "none") return ["picture", "word", "sentence", "picture"];
  const base: Prompt["kind"][] = ["word", "sentence", "picture", "word", "sentence", "story"];
  if (p.reads === "pular") base.push("read");
  return base;
}

async function doneIds(chat: ChatId): Promise<string[]> {
  const sp = await mySpeaker();
  const rows = must(await sb().from("prompt_done").select("prompt_id").eq("speaker_id", sp.speaker_id).eq("chat", chat)) as { prompt_id: string }[];
  return rows.map((r) => r.prompt_id);
}

async function signedUrl(path: string): Promise<string | null> {
  const { data } = await sb().storage.from("recordings").createSignedUrl(path, 60 * 30);
  return data?.signedUrl ?? null;
}

const extOf = (mime: string) => (mime.includes("mp4") || mime.includes("aac") || mime.includes("m4a") ? "m4a" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : "webm");

const againReason = (r: string | null | undefined): StudioAgainReason => (r === "noise" || r === "misread" ? r : "other");

export const supabaseBackend: Backend = {
  async sendCode(method, contact, captchaToken) {
    const options = {
      shouldCreateUser: true,
      ...(config.turnstileSiteKey && captchaToken ? { captchaToken } : {}),
      ...(method === "whatsapp" ? { channel: "whatsapp" as const } : {}),
    };
    const { error } = await sb().auth.signInWithOtp({ ...otpTarget(method, contact), options } as Parameters<ReturnType<typeof sb>["auth"]["signInWithOtp"]>[0]);
    if (error) throw new Error(error.message);
  },

  async verifyCode(method, contact, code) {
    const t = otpTarget(method, contact);
    const { error } =
      "email" in t
        ? await sb().auth.verifyOtp({ email: t.email!, token: code, type: "email" })
        : await sb().auth.verifyOtp({ phone: t.phone!, token: code, type: "sms" });
    if (error) throw new Error("wrong_code");
    me = null;
    await mySpeaker();
    const s = await sessionNow();
    if (!s) throw new Error("wrong_code");
    return s;
  },

  getSession: sessionNow,

  async signOut() {
    me = null;
    await sb().auth.signOut();
  },

  async getProfile() {
    if (!(await sessionNow())) return null;
    me = null;
    return toProfile(await mySpeaker());
  },

  async saveProfile(patch) {
    const sp = await mySpeaker();
    const row = must(await sb().from("speakers").update(profilePatch(patch)).eq("speaker_id", sp.speaker_id).select().single()) as SpeakerRow;
    me = row;
    return toProfile(row);
  },

  async isNicknameFree(nickname) {
    return !!must(await sb().rpc("nickname_free", { n: nickname }));
  },

  async nextPrompt(chat, filter, profile, skipIds) {
    const done = new Set([...(await doneIds(chat)), ...skipIds]);
    const audience = chat === "studio" ? "studio" : "everyone";
    const rows = must(
      await sb().from("prompts").select("*").eq("active", true).is("replaced_by", null).eq("audience", audience).order("id"),
    ) as PromptRow[];
    const pool = rows.map(toPrompt).filter((p) => !done.has(p.id));
    if (chat === "studio") {
      // lines the admin sent back ("record it again") come first, with a friendly note
      const sp = await mySpeaker();
      const rejected = must(
        await sb().from("recordings").select("prompt_id, reason").eq("speaker_id", sp.speaker_id).eq("chat", "studio").in("status", ["bin", "archived"]).order("created_at"),
      ) as { prompt_id: string; reason: string | null }[];
      const why = new Map(rejected.map((r) => [r.prompt_id, r.reason]));
      const back = pool.find((p) => why.has(p.id));
      if (back) return { ...back, again: againReason(why.get(back.id)) };
      return pool[0] ?? null;
    }
    const kinds = kindsFor(filter, profile);
    const n = done.size;
    for (let i = 0; i < kinds.length; i++) {
      const kind = kinds[(n + i) % kinds.length];
      const p = pool.find((x) => x.kind === kind);
      if (p) return p;
    }
    return null;
  },

  async markPromptDone(chat, promptId, how, reason) {
    const sp = await mySpeaker();
    must(
      await sb()
        .from("prompt_done")
        .upsert({ speaker_id: sp.speaker_id, chat, prompt_id: promptId, how, reason: reason ?? null }, { onConflict: "speaker_id,chat,prompt_id" }),
    );
  },

  async uploadRecording(rec, audio, onProgress) {
    if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("network");
    const sp = await mySpeaker();
    const path = `${sp.speaker_id}/${rec.id}.${extOf(rec.mime)}`;
    onProgress(0.1);
    const up = await sb().storage.from("recordings").upload(path, audio, { contentType: rec.mime.split(";")[0], upsert: true });
    if (up.error) throw new Error("network");
    onProgress(0.8);
    const { error } = await sb()
      .from("recordings")
      .insert({
        id: rec.id,
        speaker_id: sp.speaker_id,
        prompt_id: rec.promptId,
        shown_lang: sp.ui_lang,
        chat: rec.chat === "studio" ? "studio" : "main",
        duration_s: Math.max(0.1, Math.round(rec.durationSec * 10) / 10),
        mime: rec.mime,
        quality: rec.quality,
        audio_path: path,
        created_at: rec.createdAt,
      });
    // 23505 = already saved (a retry after a lost answer): that's fine
    if (error && error.code !== "23505") throw new Error("network");
    onProgress(1);
  },

  async listRecordings() {
    if (!(await sessionNow())) return [];
    const sp = await mySpeaker();
    const rows = must(await sb().from("recordings").select("*").eq("speaker_id", sp.speaker_id).order("created_at", { ascending: false })) as RecordingRow[];
    return rows.map(toRecording);
  },

  async getRecordingAudio(id) {
    const rows = must(await sb().from("recordings").select("audio_path").eq("id", id).limit(1)) as { audio_path: string }[];
    return rows[0] ? signedUrl(rows[0].audio_path) : null;
  },

  async deleteRecording(id) {
    const rows = must(await sb().from("recordings").select("audio_path").eq("id", id).limit(1)) as { audio_path: string }[];
    must(await sb().from("recordings").delete().eq("id", id));
    if (rows[0]) await sb().storage.from("recordings").remove([rows[0].audio_path]);
  },

  async nextExpertTask(doneTaskIds) {
    // main job first: transcribe recordings; translate only when nothing is left
    const rows = must(await sb().rpc("next_transcribe_task", { skip_ids: doneTaskIds })) as {
      id: string;
      duration_s: number;
      prompt_kind: Prompt["kind"];
      prompt_text: string;
      ai_draft: DraftJson;
      second_draft: DraftJson;
      audio_path: string;
    }[];
    const r = rows[0];
    if (r) {
      taskAudio.set(r.id, r.audio_path);
      return {
        type: "transcribe",
        id: r.id,
        durationSec: r.duration_s,
        promptText: r.prompt_text,
        promptKind: (r.prompt_kind === "studio" ? "read" : r.prompt_kind) as "word" | "sentence" | "picture" | "story" | "read",
        mainDraft: { text: r.ai_draft?.text ?? "", unsure: r.ai_draft?.unsure ?? [], model: r.ai_draft?.model || config.asrMainModel },
        secondDraft: { text: r.second_draft?.text ?? "", model: r.second_draft?.model || config.asrSecondModel },
      } satisfies ExpertTask;
    }
    const done = new Set([...doneTaskIds, ...(await doneIds("experts"))]);
    const prompts = must(
      await sb().from("prompts").select("*").eq("active", true).is("replaced_by", null).eq("audience", "experts").order("id"),
    ) as PromptRow[];
    const t = prompts.find((p) => !done.has(p.id) && (p.kind === "sentence" || p.kind === "story"));
    if (!t) return null;
    translateIds.add(t.id);
    return { type: "translate", id: t.id, size: t.kind === "story" ? "story" : "sentence", en: t.en, fr: t.fr };
  },

  async expertDoneSince(since) {
    const n = await sb().rpc("my_expert_done_since", { since: since.toISOString() });
    return n.error ? 0 : Number(n.data ?? 0); // 0 until 004_studio_and_today.sql is run
  },

  async getTaskAudio(taskId) {
    const path = taskAudio.get(taskId);
    return path ? signedUrl(path) : null;
  },

  async submitExpertTask(taskId, result) {
    if (translateIds.has(taskId)) {
      const sp = await mySpeaker();
      must(await sb().from("translations").insert({ prompt_id: taskId, speaker_id: sp.speaker_id, pular: result.text.trim() }));
      await supabaseBackend.markPromptDone("experts", taskId, "answered");
      return;
    }
    must(
      await sb().rpc("submit_transcript", {
        rec_id: taskId,
        txt: result.text,
        model: result.model ?? null,
        meaning: result.meaningCheck ?? null,
        cant_tell: !!result.cantTell,
      }),
    );
  },

  async sendDeleteCode() {
    // a fresh code to the same phone/email proves it's really the owner
    const s = await sessionNow();
    if (!s) throw new Error("not_logged_in");
    const { error } = await sb().auth.signInWithOtp({
      ...otpTarget(s.method, s.contact),
      options: { shouldCreateUser: false, ...(s.method === "whatsapp" ? { channel: "whatsapp" as const } : {}) },
    } as Parameters<ReturnType<typeof sb>["auth"]["signInWithOtp"]>[0]);
    if (error) throw new Error(error.message);
  },

  async deleteAccount(code) {
    const s = await sessionNow();
    if (!s) throw new Error("not_logged_in");
    const t = otpTarget(s.method, s.contact);
    const v =
      "email" in t
        ? await sb().auth.verifyOtp({ email: t.email!, token: code, type: "email" })
        : await sb().auth.verifyOtp({ phone: t.phone!, token: code, type: "sms" });
    if (v.error || !v.data.session) throw new Error("wrong_code");
    // the server route anonymises the speaker row and deletes the login (needs the secret key)
    const res = await fetch("/api/account/delete", { method: "POST", headers: { Authorization: "Bearer " + v.data.session.access_token } });
    if (!res.ok) throw new Error("delete_failed");
    me = null;
    await sb().auth.signOut({ scope: "local" });
  },
};
