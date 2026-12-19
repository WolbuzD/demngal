/** Database rows (snake_case, see supabase/setup.sql) and how they map to app types. */
import type { AdminPrompt, Speaker, Submission } from "../../admin/types";
import type { Profile, Prompt, Recording, ReviewStatus } from "../../types";

export interface SpeakerRow {
  speaker_id: string;
  user_id: string | null;
  nickname: string | null;
  country_live: string;
  country_grew: string;
  gender: Profile["gender"];
  age_range: Profile["ageRange"];
  reads: Profile["reads"];
  ui_lang: Profile["uiLang"];
  roles: Profile["roles"];
  trusted: boolean;
  split: Speaker["split"];
  consent_at: string | null;
  studio_consent_at: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface PromptRow {
  id: string;
  kind: Prompt["kind"];
  audience: AdminPrompt["audience"];
  en: string;
  fr: string;
  pular: string | null;
  scene: string | null;
  topic: string;
  active: boolean;
  replaced_by: string | null;
  audio_en: string | null;
  audio_fr: string | null;
  audio_en_state: "missing" | "tts" | "human";
  audio_fr_state: "missing" | "tts" | "human";
  from_recording?: string | null;
}

export interface DraftJson {
  text?: string;
  unsure?: number[];
  model?: string;
}

export interface RecordingRow {
  id: string;
  speaker_id: string;
  prompt_id: string;
  prompt_kind: Prompt["kind"];
  prompt_en: string;
  prompt_fr: string;
  prompt_pular: string | null;
  shown_lang: "en" | "fr";
  chat: "main" | "studio";
  duration_s: number;
  mime: string;
  quality: Recording["quality"];
  audio_path: string;
  created_at: string;
  status: Submission["status"];
  reason: Submission["reason"] | null;
  ai_draft: DraftJson;
  second_draft: DraftJson;
  expert_speaker_id: string | null;
  expert_text: string | null;
  expert_meaning: Submission["meaningCheck"] | null;
  expert_cant_tell: boolean | null;
  expert_model: string | null;
  expert_at: string | null;
  transcript: string | null;
  meaning_check: Submission["meaningCheck"] | null;
  verified_by: Submission["verifiedBy"] | null;
  model_used: string | null;
  changed_share: number | null;
  send_to_studio: boolean;
  delete_at: string | null;
}

export const toProfile = (r: SpeakerRow): Profile => ({
  speakerId: r.speaker_id,
  nickname: r.nickname ?? "",
  countryLive: r.country_live,
  countryGrew: r.country_grew,
  gender: r.gender,
  ageRange: r.age_range,
  reads: r.reads,
  uiLang: r.ui_lang,
  roles: r.roles ?? [],
  consentAt: r.consent_at,
  studioConsentAt: r.studio_consent_at,
});

/** Only the fields a contributor may change themselves (the rest is refused by the database). */
export function profilePatch(p: Partial<Profile>) {
  const out: Record<string, unknown> = {};
  if (p.nickname !== undefined) out.nickname = p.nickname.trim();
  if (p.countryLive !== undefined) out.country_live = p.countryLive;
  if (p.countryGrew !== undefined) out.country_grew = p.countryGrew;
  if (p.gender !== undefined) out.gender = p.gender;
  if (p.ageRange !== undefined) out.age_range = p.ageRange;
  if (p.reads !== undefined) out.reads = p.reads;
  if (p.uiLang !== undefined) out.ui_lang = p.uiLang;
  if (p.consentAt !== undefined) out.consent_at = p.consentAt;
  if (p.studioConsentAt !== undefined) out.studio_consent_at = p.studioConsentAt;
  return out;
}

export const toSpeaker = (r: SpeakerRow): Speaker => ({
  speakerId: r.speaker_id,
  nickname: r.nickname ?? (r.deleted_at ? "(deleted account)" : "(no nickname yet)"),
  countryLive: r.country_live,
  countryGrew: r.country_grew,
  gender: r.gender,
  ageRange: r.age_range,
  reads: r.reads,
  roles: r.roles ?? [],
  trusted: r.trusted,
  split: r.split,
  createdAt: r.created_at,
});

export const toPrompt = (r: PromptRow): Prompt => ({
  id: r.id,
  kind: r.kind,
  en: r.en,
  fr: r.fr,
  pular: r.pular ?? undefined,
  scene: r.scene ?? undefined,
  topic: r.topic,
  audio: {
    ...(r.audio_en && r.audio_en_state !== "missing" ? { en: r.audio_en } : {}),
    ...(r.audio_fr && r.audio_fr_state !== "missing" ? { fr: r.audio_fr } : {}),
  },
});

export const toAdminPrompt = (r: PromptRow, uses: number): AdminPrompt => ({
  ...toPrompt(r),
  audience: r.audience,
  active: r.active,
  uses,
  audioState: { en: r.audio_en_state, fr: r.audio_fr_state },
  replacedBy: r.replaced_by ?? undefined,
  fromRecording: r.from_recording ?? undefined,
});

export function reviewOf(status: Submission["status"]): ReviewStatus {
  return status === "approved" || status === "speech_only" ? "approved" : status === "pending" ? "pending" : "rejected";
}

export const toRecording = (r: RecordingRow): Recording => ({
  id: r.id,
  promptId: r.prompt_id,
  promptKind: r.prompt_kind,
  promptText: r.prompt_pular ?? (r.shown_lang === "en" ? r.prompt_en : r.prompt_fr),
  chat: r.chat,
  durationSec: r.duration_s,
  mime: r.mime,
  createdAt: r.created_at,
  upload: "sent",
  review: reviewOf(r.status),
  quality: r.quality,
});

const draft = (d: DraftJson | null, fallbackModel: string) => ({ text: d?.text ?? "", unsure: d?.unsure ?? [], model: d?.model || fallbackModel });

export const toSubmission = (r: RecordingRow, nickOf: (speakerId: string) => string, models: { main: string; second: string }): Submission => ({
  id: r.id,
  promptId: r.prompt_id,
  promptKind: r.prompt_kind,
  promptEn: r.prompt_en,
  promptFr: r.prompt_fr,
  promptPular: r.prompt_pular ?? undefined,
  shownLang: r.shown_lang,
  chat: r.chat,
  speakerId: r.speaker_id,
  durationSec: r.duration_s,
  createdAt: r.created_at,
  status: r.status,
  reason: r.reason ?? undefined,
  aiDraft: draft(r.ai_draft, models.main),
  secondDraft: draft(r.second_draft, models.second),
  expert:
    r.expert_speaker_id && r.expert_at
      ? {
          speakerId: r.expert_speaker_id,
          nickname: nickOf(r.expert_speaker_id),
          text: r.expert_text ?? "",
          meaningCheck: r.expert_meaning ?? undefined,
          cantTell: r.expert_cant_tell ?? undefined,
          at: r.expert_at,
        }
      : undefined,
  transcript: r.transcript ?? undefined,
  meaningCheck: r.meaning_check ?? undefined,
  verifiedBy: r.verified_by ?? undefined,
  modelUsed: r.model_used ?? undefined,
  changedShare: r.changed_share ?? undefined,
  sendToStudio: r.send_to_studio,
  deleteAt: r.delete_at ?? undefined,
  audioRef: { kind: "remote", path: r.audio_path },
});
