import type { ExportRow, Speaker, Submission } from "./types";

/** Purpose tags for a reviewed recording. asr: any verified main-chat speech. mt: verified pair. tts: Studio. */
export function purposes(s: Submission, includePartly: boolean): ("asr" | "mt" | "tts")[] {
  if (s.status !== "approved" && s.status !== "speech_only") return [];
  if (!s.transcript) return [];
  if (s.chat === "studio") return ["tts"];
  const p: ("asr" | "mt" | "tts")[] = ["asr"];
  const pairOk = s.meaningCheck === "yes" || (includePartly && s.meaningCheck === "partly");
  if (s.status === "approved" && (s.promptKind === "word" || s.promptKind === "sentence") && pairOk) p.push("mt");
  return p;
}

const speechType = (s: Submission): ExportRow["speech_type"] =>
  s.promptKind === "read" || s.promptKind === "studio" ? "read" : s.promptKind === "word" || s.promptKind === "sentence" ? "prompted" : "free";

/**
 * metadata.csv rows: verified items only, hidden spk_ id only. Nicknames and
 * contact details are never exported.
 */
export function exportRows(subs: Submission[], speakers: Speaker[], includePartly: boolean): ExportRow[] {
  const sp = new Map(speakers.map((s) => [s.speakerId, s]));
  const rows: ExportRow[] = [];
  for (const s of subs) {
    const tags = purposes(s, includePartly);
    if (!tags.length) continue;
    const who = sp.get(s.speakerId);
    const pair = tags.includes("mt");
    const promptStatus = (txt: string) => (!txt ? "none" : pair ? "verified" : "prompt");
    rows.push({
      clip_id: s.id,
      source_type: s.chat === "studio" ? "studio" : "collector",
      source_name: "demngal_app",
      source_ref: s.promptId,
      permission: s.chat === "studio" ? "app_consent+studio_voice_consent" : "app_consent",
      speaker_id: s.speakerId,
      domain: "everyday",
      purpose: tags.join("+"),
      split: who?.split ?? "train",
      pular_text: s.transcript ?? "",
      pular_status: "verified",
      verified_by: s.verifiedBy ?? "admin",
      fr_text: s.promptKind === "studio" ? "" : s.promptFr,
      fr_status: s.promptKind === "studio" ? "none" : promptStatus(s.promptFr),
      en_text: s.promptKind === "studio" ? "" : s.promptEn,
      en_status: s.promptKind === "studio" ? "none" : promptStatus(s.promptEn),
      meaning_check: s.meaningCheck ?? "",
      prompt_kind: s.promptKind,
      speech_type: speechType(s),
      duration_s: s.durationSec,
      model_used: s.modelUsed ?? "",
      words_changed_vs_draft: typeof s.changedShare === "number" ? s.changedShare.toFixed(3) : "",
      country_live: who?.countryLive ?? "",
      country_grew: who?.countryGrew ?? "",
      gender: who?.gender ?? "",
      age_range: who?.ageRange ?? "",
      reads_pular: who?.reads ?? "",
    });
  }
  return rows;
}
