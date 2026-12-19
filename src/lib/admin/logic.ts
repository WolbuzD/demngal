/**
 * Review rules shared by the demo and the Supabase admin, so both behave
 * the same way.
 */
import type { AdminPrompt, Overview, RejectReason, ReviewDecision, Submission } from "./types";
import { words } from "../util";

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

export function computeOverview(subs: Submission[], speakerCount: number): Overview {
  const ok = subs.filter((s) => s.status === "approved" || s.status === "speech_only");
  const asr = ok.filter((s) => s.chat === "main");
  const read = asr.filter((s) => s.promptKind === "read");
  const sum = (a: Submission[]) => a.reduce((t, s) => t + s.durationSec, 0);
  const changed = ok.filter((s) => typeof s.changedShare === "number" && s.chat !== "studio");
  return {
    hoursApproved: sum(asr) / 3600,
    hoursPending: sum(subs.filter((s) => s.status === "pending")) / 3600,
    speakers: speakerCount,
    speakersWithApproved: new Set(asr.map((s) => s.speakerId)).size,
    pairsVerified: ok.filter((s) => s.status === "approved" && s.meaningCheck === "yes").length,
    ttsHours: sum(ok.filter((s) => s.chat === "studio")) / 3600,
    readShare: sum(asr) ? sum(read) / sum(asr) : 0,
    pending: subs.filter((s) => s.status === "pending").length,
    expertChecked: subs.filter((s) => s.status === "pending" && s.expert).length,
    aiChangedShare: changed.length ? changed.reduce((t, s) => t + (s.changedShare ?? 0), 0) / changed.length : null,
    bin: subs.filter((s) => s.status === "bin").length,
  };
}

/** What a review decision changes on a recording. */
export function decisionPatch(s: Submission, d: ReviewDecision): Partial<Submission> {
  if (d.action === "approve") {
    const text = (d.transcript ?? "").trim();
    if (!text) throw new Error("transcript_required");
    const meaningNo = d.meaningCheck === "no";
    const studio = s.chat === "studio"; // Studio lines have no AI draft: no model, no "words changed" score
    const modelUsed = studio ? undefined : d.modelUsed || s.aiDraft.model;
    return {
      status: meaningNo ? "speech_only" : "approved",
      reason: meaningNo ? "mismatch" : undefined,
      transcript: text,
      meaningCheck: d.meaningCheck,
      modelUsed,
      changedShare: studio ? undefined : changedShare(modelUsed === s.secondDraft.model ? s.secondDraft.text : s.aiDraft.text, text),
      verifiedBy: "admin",
      sendToStudio: !!d.sendToStudio,
      deleteAt: undefined,
    };
  }
  const r = d.reason ?? "other";
  // a rejected Studio recording is never kept: bin (deleted after 7 days)
  if (s.chat === "studio") return { reason: r, status: "bin", deleteAt: new Date(Date.now() + 7 * 864e5).toISOString(), sendToStudio: false };
  // a rejected recording never goes to Studio
  if (r === "mismatch") {
    // clear Pular, wrong answer: keep for speech only (needs a transcript)
    return { reason: r, status: "speech_only", transcript: (d.transcript ?? "").trim() || undefined, meaningCheck: "no", sendToStudio: false };
  }
  if (r === "wrong_language") return { reason: r, status: "archived", sendToStudio: false };
  return { reason: r, status: "bin", deleteAt: new Date(Date.now() + 7 * 864e5).toISOString(), sendToStudio: false };
}

/** Studio reject reasons: which ones send the line back to the same speaker. */
export const STUDIO_AGAIN: Partial<Record<RejectReason, boolean>> = { noise: true, misread: true, wrong_language: false };

/** Should this recording have a Studio line? Starred, approved (or speech only) and with checked Pular text. */
export function wantsStudio(s: Pick<Submission, "sendToStudio" | "status" | "transcript" | "chat">): boolean {
  return !!s.sendToStudio && s.chat !== "studio" && (s.status === "approved" || s.status === "speech_only") && !!s.transcript?.trim();
}

/**
 * What to do with the Studio line of a recording after a review decision.
 *  - starred + approved, no line yet → create one (Pular = the approved transcript)
 *  - line exists, not read yet → update its Pular text / switch it back on
 *  - un-starred or rejected → delete the line if nobody read it yet, else switch it off
 */
export type StudioStep =
  | { do: "create"; pular: string }
  | { do: "update"; id: string; pular: string }
  | { do: "delete"; id: string }
  | { do: "deactivate"; id: string }
  | { do: "nothing" };

export function studioStep(
  s: Pick<Submission, "sendToStudio" | "status" | "transcript" | "chat">,
  line: Pick<AdminPrompt, "id" | "pular" | "active"> | undefined,
  lineUsed: boolean,
): StudioStep {
  const want = wantsStudio(s);
  const pular = (s.transcript ?? "").trim();
  if (want && !line) return { do: "create", pular };
  if (want && line) return lineUsed || (line.pular === pular && line.active) ? { do: "nothing" } : { do: "update", id: line.id, pular };
  if (!want && line) return lineUsed ? (line.active ? { do: "deactivate", id: line.id } : { do: "nothing" }) : { do: "delete", id: line.id };
  return { do: "nothing" };
}

export const BIN_DAYS = 7;

/** Next free id for a new prompt: w001, s012… */
export function nextPromptId(list: Pick<AdminPrompt, "id">[], kind: AdminPrompt["kind"]): string {
  const prefix = { word: "w", sentence: "s", picture: "p", story: "t", read: "r", studio: "v" }[kind] ?? "x";
  let n = list.filter((x) => x.id.startsWith(prefix)).length + 1;
  while (list.some((x) => x.id === prefix + String(n).padStart(3, "0"))) n++;
  return prefix + String(n).padStart(3, "0");
}

/** Id for the next version of a prompt that already has recordings: s001 → s001-v2. */
export function nextVersionId(list: Pick<AdminPrompt, "id">[], id: string): string {
  const base = id.replace(/-v\d+$/, "");
  let v = 2;
  while (list.some((x) => x.id === `${base}-v${v}`)) v++;
  return `${base}-v${v}`;
}

/** Clean prompt fields from the form/CSV. */
export function cleanPrompt(p: Partial<AdminPrompt> & Pick<AdminPrompt, "kind" | "en" | "fr" | "topic" | "audience">) {
  return {
    kind: p.kind,
    en: p.en.trim(),
    fr: p.fr.trim(),
    pular: p.audience === "studio" || p.kind === "read" ? p.pular?.trim() || undefined : undefined,
    topic: p.topic.trim() || "everyday",
    scene: p.scene,
    audience: p.audience,
    active: p.active ?? true,
  };
}
