/**
 * Supabase admin backend (NEXT_PUBLIC_BACKEND=supabase). Admin = a normal
 * Supabase login (email + password) whose user id is in the "admins" table.
 * The security rules in supabase/setup.sql check that on every request.
 */
import { config } from "../../config";
import { must, supabase } from "../../supabase/client";
import type { AdminBackend, AdminPrompt, AdminSettings, Submission } from "../../admin/types";
import { cleanPrompt, computeOverview, decisionPatch, nextPromptId, nextVersionId, studioStep } from "../../admin/logic";
import { toAdminPrompt, toSpeaker, toSubmission, type PromptRow, type RecordingRow, type SpeakerRow } from "./rows";

const sb = () => supabase();

const DEFAULT_SETTINGS: AdminSettings = {
  asrMainModel: config.asrMainModel,
  asrSecondModel: config.asrSecondModel,
  dailyGoal: config.dailyGoal,
  inviteText: "",
  splitFrozen: false,
  spotCheckShare: 0.15,
};

async function isAdmin(): Promise<boolean> {
  const { data } = await sb().auth.getSession();
  if (!data.session) return false;
  const r = await sb().rpc("is_admin");
  return !r.error && r.data === true;
}

async function speakers(): Promise<SpeakerRow[]> {
  return must(await sb().from("speakers").select("*").order("created_at", { ascending: false })) as SpeakerRow[];
}

/** Submission fields → database columns (only what a decision changes). */
function toColumns(p: Partial<Submission>) {
  const c: Record<string, unknown> = {};
  if ("status" in p) c.status = p.status;
  if ("reason" in p) c.reason = p.reason ?? null;
  if ("transcript" in p) c.transcript = p.transcript ?? null;
  if ("meaningCheck" in p) c.meaning_check = p.meaningCheck ?? null;
  if ("verifiedBy" in p) c.verified_by = p.verifiedBy ?? null;
  if ("modelUsed" in p) c.model_used = p.modelUsed ?? null;
  if ("changedShare" in p) c.changed_share = p.changedShare ?? null;
  if ("sendToStudio" in p) c.send_to_studio = !!p.sendToStudio;
  if ("deleteAt" in p) c.delete_at = p.deleteAt ?? null;
  return c;
}

async function loadSubmissions(): Promise<Submission[]> {
  const [rows, sps, st] = await Promise.all([
    sb().from("recordings").select("*").order("created_at", { ascending: false }),
    speakers(),
    supabaseAdmin.getSettings(),
  ]);
  const recs = must(rows) as RecordingRow[];
  // binned recordings are deleted after 7 days (audio file too)
  const now = Date.now();
  const expired = recs.filter((r) => r.status === "bin" && r.delete_at && Date.parse(r.delete_at) < now);
  if (expired.length) {
    await sb().storage.from("recordings").remove(expired.map((r) => r.audio_path));
    await sb().from("recordings").delete().in("id", expired.map((r) => r.id));
  }
  const nick = new Map(sps.map((s) => [s.speaker_id, s.nickname ?? "?"]));
  const models = { main: st.asrMainModel, second: st.asrSecondModel };
  return recs.filter((r) => !expired.includes(r)).map((r) => toSubmission(r, (id) => nick.get(id) ?? "?", models));
}

async function getOne(id: string): Promise<Submission> {
  const st = await supabaseAdmin.getSettings();
  const r = must(await sb().from("recordings").select("*").eq("id", id).single()) as RecordingRow;
  const sps = await speakers();
  const nick = new Map(sps.map((s) => [s.speaker_id, s.nickname ?? "?"]));
  return toSubmission(r, (x) => nick.get(x) ?? "?", { main: st.asrMainModel, second: st.asrSecondModel });
}

async function promptRows(): Promise<PromptRow[]> {
  return must(await sb().from("prompts").select("*").order("id")) as PromptRow[];
}

/** ⭐ Send to Studio: keep the recording's Studio line in step with the review decision. */
async function syncStudioLine(sub: Submission) {
  const line = (must(await sb().from("prompts").select("*").eq("from_recording", sub.id)) as PromptRow[])[0];
  const used = line ? (must(await sb().from("recordings").select("id").eq("prompt_id", line.id).limit(1)) as unknown[]).length > 0 : false;
  const step = studioStep(sub, line && { id: line.id, pular: line.pular ?? undefined, active: line.active }, used);
  if (step.do === "create") {
    // FR/EN = the prompt the speaker answered (kept for the dataset); the Studio reader sees the Pular.
    const rec = must(await sb().from("recordings").select("prompt_id, prompt_en, prompt_fr").eq("id", sub.id).single()) as {
      prompt_id: string;
      prompt_en: string;
      prompt_fr: string;
    };
    const src = (must(await sb().from("prompts").select("topic").eq("id", rec.prompt_id)) as { topic: string }[])[0];
    const id = nextPromptId(await promptRows(), "studio");
    must(
      await sb().from("prompts").insert({
        id,
        kind: "studio",
        audience: "studio",
        en: rec.prompt_en,
        fr: rec.prompt_fr,
        pular: step.pular,
        topic: src?.topic ?? "everyday",
        active: true,
        from_recording: sub.id,
      }),
    );
  } else if (step.do === "update") {
    must(await sb().from("prompts").update({ pular: step.pular, active: true }).eq("id", step.id));
  } else if (step.do === "delete") {
    must(await sb().from("prompts").delete().eq("id", step.id));
  } else if (step.do === "deactivate") {
    must(await sb().from("prompts").update({ active: false }).eq("id", step.id));
  }
}

export const supabaseAdmin: AdminBackend = {
  async signIn(email, password) {
    const { error } = await sb().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw new Error("bad_login");
    if (!(await isAdmin())) {
      await sb().auth.signOut({ scope: "local" });
      throw new Error("bad_login");
    }
  },
  async signOut() {
    await sb().auth.signOut({ scope: "local" });
  },
  isSignedIn: isAdmin,

  async overview() {
    const [subs, sps] = await Promise.all([loadSubmissions(), speakers()]);
    return computeOverview(subs, sps.filter((s) => !s.deleted_at).length);
  },

  listSubmissions: loadSubmissions,

  async getSubmissionAudio(s) {
    if (s.audioRef.kind !== "remote") return null;
    const { data } = await sb().storage.from("recordings").createSignedUrl(s.audioRef.path, 60 * 30);
    return data?.signedUrl ?? null;
  },

  async decide(id, d) {
    const cur = await getOne(id);
    must(await sb().from("recordings").update(toColumns(decisionPatch(cur, d))).eq("id", id));
    // Studio "record it again": the line goes back into that speaker's Studio queue
    if (cur.chat === "studio" && d.action === "reject" && d.again) {
      must(await sb().from("prompt_done").delete().match({ speaker_id: cur.speakerId, chat: "studio", prompt_id: cur.promptId }));
    }
    const after = await getOne(id);
    await syncStudioLine(after);
    return after;
  },

  async undoBin(id) {
    must(await sb().from("recordings").update({ status: "pending", reason: null, delete_at: null }).eq("id", id));
    return getOne(id);
  },

  async listPrompts() {
    const [rows, uses] = await Promise.all([promptRows(), sb().from("recordings").select("prompt_id")]);
    const counts = new Map<string, number>();
    for (const r of (must(uses) as { prompt_id: string }[])) counts.set(r.prompt_id, (counts.get(r.prompt_id) ?? 0) + 1);
    return rows.map((r) => toAdminPrompt(r, counts.get(r.id) ?? 0));
  },

  async savePrompt(p, editId) {
    const list = await promptRows();
    const c = cleanPrompt(p);
    const row = {
      kind: c.kind,
      audience: c.audience,
      en: c.en,
      fr: c.fr,
      pular: c.pular ?? null,
      scene: c.scene ?? null,
      topic: c.topic,
      active: c.active,
    };
    const fresh = { audio_en: null, audio_fr: null, audio_en_state: "missing", audio_fr_state: "missing" };
    let id: string;
    if (editId) {
      const old = list.find((x) => x.id === editId);
      if (!old) throw new Error("not_found");
      const used = must(await sb().from("recordings").select("id").eq("prompt_id", editId).limit(1)) as { id: string }[];
      if (used.length) {
        // keep the old prompt for the recordings that answered it; the new version gets id-v2, id-v3…
        id = nextVersionId(list, editId);
        must(await sb().from("prompts").insert({ id, ...row, ...fresh }));
        must(await sb().from("prompts").update({ replaced_by: id, active: false }).eq("id", editId));
      } else {
        id = editId;
        const sameText = old.en === row.en && old.fr === row.fr;
        must(await sb().from("prompts").update({ ...row, ...(sameText ? {} : fresh) }).eq("id", editId));
      }
    } else {
      id = nextPromptId(list, c.kind);
      must(await sb().from("prompts").insert({ id, ...row, ...fresh }));
    }
    const saved = must(await sb().from("prompts").select("*").eq("id", id).single()) as PromptRow;
    return toAdminPrompt(saved, 0);
  },

  async setPromptActive(id, active) {
    must(await sb().from("prompts").update({ active }).eq("id", id));
  },

  async generatePromptAudio(id): Promise<AdminPrompt> {
    // The server route holds the Google key; we send our login token so it can check we are an admin.
    const { data } = await sb().auth.getSession();
    if (!data.session) throw new Error("Please log in again.");
    const res = await fetch("/api/admin/prompt-audio", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${data.session.access_token}` },
      body: JSON.stringify({ id }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new Error(`Could not make the audio: ${body.error ?? res.status}`);
    const row = must(await sb().from("prompts").select("*").eq("id", id).single()) as PromptRow;
    return toAdminPrompt(row, 0);
  },

  async listSpeakers() {
    return (await speakers()).filter((s) => !s.deleted_at || s.nickname).map(toSpeaker);
  },

  async updateSpeaker(id, patch) {
    const row = must(
      await sb().rpc("admin_update_speaker", {
        sid: id,
        new_roles: patch.roles ?? null,
        new_trusted: patch.trusted ?? null,
        new_split: patch.split ?? null,
      }),
    ) as SpeakerRow;
    return toSpeaker(row);
  },

  async getSettings() {
    const { data } = await sb().from("app_settings").select("data").eq("id", 1).maybeSingle();
    return { ...DEFAULT_SETTINGS, ...((data?.data as Partial<AdminSettings>) ?? {}) };
  },

  async saveSettings(patch) {
    const next = { ...(await supabaseAdmin.getSettings()), ...patch };
    must(await sb().from("app_settings").update({ data: next }).eq("id", 1));
    return next;
  },
};
