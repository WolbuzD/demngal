export type Lang = "en" | "fr";
export type LoginMethod = "whatsapp" | "email";
export type Role = "expert" | "studio";
export type ReadsPular = "pular" | "other" | "none";
export type Gender = "woman" | "man" | "no_say";
export type AgeRange = "18-24" | "25-34" | "35-44" | "45-54" | "55+";

export type PromptKind = "word" | "sentence" | "picture" | "story" | "read" | "studio";
export type ChatId = "main" | "experts" | "studio";

export interface Session {
  userId: string;
  method: LoginMethod;
  /** Phone number or email. Only the login system sees this. */
  contact: string;
}

export interface Profile {
  /** Hidden id used in the dataset, e.g. spk_3f9a1c22. */
  speakerId: string;
  nickname: string;
  countryLive: string; // ISO code, e.g. "GN"
  countryGrew: string;
  gender: Gender;
  ageRange: AgeRange;
  reads: ReadsPular;
  uiLang: Lang;
  roles: Role[];
  consentAt: string | null;
  studioConsentAt: string | null;
}

export interface Prompt {
  id: string;
  kind: PromptKind;
  en: string;
  fr: string;
  /** Pular text to read aloud (read + studio prompts only). */
  pular?: string;
  /** Picture scene id (picture prompts). */
  scene?: string;
  topic: string;
  /** Pre-made audio files (Google Cloud TTS or a human recording). Missing = phone voice fallback. */
  audio?: Partial<Record<Lang, string>>;
  /** Studio: this line came back after the admin asked to record it again (why → friendly note). */
  again?: StudioAgainReason;
}

/** Why a Studio line came back to the same speaker. */
export type StudioAgainReason = "noise" | "misread" | "other";

export type UploadStatus = "queued" | "sending" | "sent" | "failed";
export type ReviewStatus = "pending" | "approved" | "rejected";

export interface Recording {
  id: string;
  promptId: string;
  promptKind: PromptKind;
  promptText: string; // what the person saw, for "My recordings"
  chat: ChatId;
  durationSec: number;
  mime: string;
  createdAt: string;
  upload: UploadStatus;
  review: ReviewStatus;
  quality: "ok" | "quiet" | "loud";
}

export type ReportReason = "translation" | "unclear" | "offensive" | "not_used" | "picture";

/** Experts chat tasks. */
export interface TranscribeTask {
  type: "transcribe";
  id: string;
  durationSec: number;
  /** Prompt the speaker saw, in the language they saw it. Hidden in step 1 (transcribe), shown in step 2 (meaning check). */
  promptText: string;
  /** Only word/sentence recordings get the step-2 meaning check (they can become translation pairs). */
  promptKind: "word" | "sentence" | "picture" | "story" | "read";
  mainDraft: { text: string; unsure: number[]; model: string };
  secondDraft: { text: string; model: string };
}
export interface TranslateTask {
  type: "translate";
  id: string;
  size: "sentence" | "story";
  en: string;
  fr: string;
}
export type ExpertTask = TranscribeTask | TranslateTask;

/**
 * Step 2 answer for word/sentence recordings: does the Pular mean the prompt?
 * yes = translation pair + speech; partly = flagged for admin review; no = speech only, not a translation pair.
 */
export type MeaningCheck = "yes" | "partly" | "no";
