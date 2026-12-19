import type {
  ChatId, ExpertTask, LoginMethod, MeaningCheck, Profile, Prompt, PromptKind, Recording, ReportReason, Session,
} from "../types";

export type PromptFilter = "mix" | Exclude<PromptKind, "studio">;

/**
 * Everything the screens need from a server. Screens only talk to this
 * interface, never to Supabase directly. Today it is served by the demo
 * backend (all on the phone). Later a Supabase backend implements the same
 * methods, and NEXT_PUBLIC_BACKEND=supabase switches to it.
 */
export interface Backend {
  // --- login (screens 2, 3) ---
  sendCode(method: LoginMethod, contact: string, captchaToken: string | null): Promise<void>;
  verifyCode(method: LoginMethod, contact: string, code: string): Promise<Session>;
  getSession(): Promise<Session | null>;
  signOut(): Promise<void>;

  // --- profile (screens 4, 5, 12) ---
  getProfile(): Promise<Profile | null>;
  saveProfile(patch: Partial<Profile>): Promise<Profile>;
  isNicknameFree(nickname: string): Promise<boolean>;

  // --- prompts (screen 8, 15b) ---
  nextPrompt(chat: ChatId, filter: PromptFilter, profile: Profile, skipIds: string[]): Promise<Prompt | null>;
  markPromptDone(chat: ChatId, promptId: string, how: "answered" | "skipped" | "reported", reason?: ReportReason): Promise<void>;

  // --- recordings (screens 9, 10, 12) ---
  /** Upload one recording. Calls onProgress(0..1). Throws on network failure. */
  uploadRecording(rec: Recording, audio: Blob, onProgress: (p: number) => void): Promise<void>;
  listRecordings(): Promise<Recording[]>;
  /** A playable URL or Blob for one of my recordings. */
  getRecordingAudio(id: string): Promise<Blob | string | null>;
  deleteRecording(id: string): Promise<void>;

  // --- Experts chat (15a) ---
  nextExpertTask(doneIds: string[]): Promise<ExpertTask | null>;
  getTaskAudio(taskId: string): Promise<Blob | string | null>;
  submitExpertTask(
    taskId: string,
    result: { text: string; model?: string; cantTell?: boolean; meaningCheck?: MeaningCheck },
  ): Promise<void>;
  /** Experts tasks I finished since this time (for the Today counter). */
  expertDoneSince(since: Date): Promise<number>;

  // --- account deletion (13) ---
  sendDeleteCode(): Promise<void>;
  deleteAccount(code: string): Promise<void>;
}
