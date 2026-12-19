import type { AgeRange, Gender, MeaningCheck, Prompt, PromptKind, ReadsPular, Role } from "../types";

export type Audience = "everyone" | "experts" | "studio";
export type Split = "train" | "dev" | "test";
export type Purpose = "asr" | "mt" | "tts";

/**
 * Review outcome of a recording.
 *  pending      waiting for the admin
 *  approved     verified; goes to the dataset
 *  speech_only  clear Pular but not what was asked: ASR yes, translation pair no
 *  bin          unusable (noise, too quiet…): deleted after 7 days
 *  archived     wrong language or another Fula variety: kept aside, flagged
 */
export type SubStatus = "pending" | "approved" | "speech_only" | "bin" | "archived";
export type RejectReason = "noise" | "quiet" | "clipped" | "incomplete" | "mismatch" | "wrong_language" | "misread" | "other";

export interface AdminPrompt extends Prompt {
  audience: Audience;
  active: boolean;
  /** How many recordings answered this prompt. */
  uses: number;
  /** Prompt audio per language: missing / tts (Google Cloud TTS) / human recording. */
  audioState: { en: "missing" | "tts" | "human"; fr: "missing" | "tts" | "human" };
  /** Studio line made from an approved recording (⭐ Send to Studio in Review). */
  fromRecording?: string;
  /** Editing a prompt that already has recordings creates a new version (id-v2); the old one stays linked. */
  replacedBy?: string;
}

export interface Speaker {
  speakerId: string; // spk_…
  nickname: string; // admin only, never exported
  countryLive: string;
  countryGrew: string;
  gender: Gender;
  ageRange: AgeRange;
  reads: ReadsPular;
  roles: Role[];
  trusted: boolean;
  split: Split;
  createdAt: string;
  demo?: boolean;
}

export interface Draft {
  text: string;
  unsure: number[];
  model: string;
}

export interface Submission {
  id: string;
  promptId: string;
  promptKind: PromptKind;
  promptEn: string;
  promptFr: string;
  promptPular?: string;
  /** Language of the app when the speaker recorded (the prompt they saw). */
  shownLang: "en" | "fr";
  chat: "main" | "studio";
  speakerId: string;
  durationSec: number;
  createdAt: string;
  status: SubStatus;
  reason?: RejectReason;
  aiDraft: Draft;
  secondDraft: Draft;
  /** Work done in the Experts chat. */
  expert?: { speakerId: string; nickname: string; text: string; meaningCheck?: MeaningCheck; cantTell?: boolean; at: string };
  /** Final verified Pular text. */
  transcript?: string;
  /** Final meaning check (word/sentence only). */
  meaningCheck?: MeaningCheck;
  verifiedBy?: "admin" | "trusted_expert";
  modelUsed?: string;
  /** Share of words changed from the AI draft (0..1), a live estimate of the model's error rate. */
  changedShare?: number;
  sendToStudio?: boolean;
  deleteAt?: string;
  /** Where to fetch the audio: a real recording on this phone (demo) or a generated demo sound. */
  audioRef: { kind: "local"; key: string } | { kind: "synthetic"; seed: number } | { kind: "remote"; path: string };
}

export interface AdminSettings {
  asrMainModel: string;
  asrSecondModel: string;
  dailyGoal: number;
  inviteText: string;
  splitFrozen: boolean;
  /** Share of each trusted expert's work still checked by the admin. */
  spotCheckShare: number;
}

export interface Overview {
  hoursApproved: number;
  hoursPending: number;
  speakers: number;
  speakersWithApproved: number;
  pairsVerified: number;
  ttsHours: number;
  readShare: number; // read speech / all approved speech (cap ~30%)
  pending: number;
  expertChecked: number;
  aiChangedShare: number | null; // avg share of words changed vs AI draft
  bin: number;
}

export const TARGETS = { asrHours: 20, asrHoursHigh: 30, speakers: 50, pairs: 10000, ttsHours: 5, ttsHoursHigh: 10, readCap: 0.3 };

export interface ReviewDecision {
  action: "approve" | "reject";
  transcript?: string;
  meaningCheck?: MeaningCheck;
  modelUsed?: string;
  reason?: RejectReason;
  sendToStudio?: boolean;
  /** Studio reject: send the line back to the same speaker to record again. */
  again?: boolean;
}

export interface ExportRow {
  clip_id: string;
  source_type: "collector" | "studio";
  source_name: string;
  source_ref: string;
  permission: string;
  speaker_id: string;
  domain: string;
  purpose: string;
  split: Split;
  pular_text: string;
  pular_status: "verified";
  verified_by: string;
  fr_text: string;
  fr_status: "verified" | "prompt" | "none";
  en_text: string;
  en_status: "verified" | "prompt" | "none";
  meaning_check: string;
  prompt_kind: string;
  speech_type: "read" | "prompted" | "free";
  duration_s: number;
  model_used: string;
  words_changed_vs_draft: string;
  country_live: string;
  country_grew: string;
  gender: string;
  age_range: string;
  reads_pular: string;
}

export interface AdminBackend {
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  isSignedIn(): Promise<boolean>;

  overview(): Promise<Overview>;

  listSubmissions(): Promise<Submission[]>;
  getSubmissionAudio(s: Submission): Promise<Blob | string | null>;
  decide(id: string, d: ReviewDecision): Promise<Submission>;
  undoBin(id: string): Promise<Submission>;

  listPrompts(): Promise<AdminPrompt[]>;
  savePrompt(p: Partial<AdminPrompt> & Pick<AdminPrompt, "kind" | "en" | "fr" | "topic" | "audience">, editId?: string): Promise<AdminPrompt>;
  setPromptActive(id: string, active: boolean): Promise<void>;
  /** Make the FR/EN read-aloud MP3s (Google Cloud TTS on the server in the real app). */
  generatePromptAudio(id: string): Promise<AdminPrompt>;

  listSpeakers(): Promise<Speaker[]>;
  updateSpeaker(id: string, patch: Partial<Pick<Speaker, "roles" | "trusted" | "split">>): Promise<Speaker>;

  getSettings(): Promise<AdminSettings>;
  saveSettings(s: Partial<AdminSettings>): Promise<AdminSettings>;
}

export type { Purpose as PurposeTag };
