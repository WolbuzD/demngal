"use client";
/* A voice-note bubble (WhatsApp style): play/pause, waveform, length, and ✓✓ ticks. */
import { Check, CheckCheck, Clock, Pause, Play, RotateCw } from "lucide-react";
import { toggleAudio, usePlayer } from "@/lib/audio/player";
import { fmtTime } from "@/lib/util";
import { useApp } from "./AppProvider";

export type NoteStatus = "draft" | "queued" | "sending" | "sent" | "failed" | "approved";

export function VoiceNote({
  id,
  getAudio,
  durationSec,
  bars,
  status,
  progress = 0,
  time,
  onRetry,
}: {
  id: string;
  getAudio: () => Promise<Blob | string | null>;
  durationSec: number;
  bars: number[];
  status: NoteStatus;
  progress?: number;
  time?: string;
  onRetry?: () => void;
}) {
  const { t } = useApp();
  const p = usePlayer();
  const mine = p.id === id;
  const playing = mine && p.status === "playing";
  const played = mine ? p.progress : 0;

  return (
    <div className="bubble-out pop ml-auto w-[min(88%,340px)] rounded-2xl px-3 py-2 shadow-sm">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={playing ? t("pause") : t("play")}
          onClick={() => void toggleAudio(id, getAudio)}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-green text-white"
        >
          {playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-0.5" />}
        </button>
        <div className="flex h-9 flex-1 items-center gap-[2px]" aria-hidden="true">
          {bars.map((b, i) => (
            <span
              key={i}
              className="w-[3px] flex-1 rounded-full"
              style={{ height: Math.max(12, b * 100) + "%", background: i / bars.length < played ? "var(--green)" : "#8fb3a0" }}
            />
          ))}
        </div>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2 text-[12px] text-muted">
        <span>{fmtTime(durationSec)}</span>
        <span className="flex items-center gap-1">
          {time}
          {status === "sending" && (
            <span className="flex items-center gap-1">
              <span className="inline-block h-1.5 w-10 overflow-hidden rounded bg-line">
                <span className="block h-full bg-green" style={{ width: Math.round(progress * 100) + "%" }} />
              </span>
            </span>
          )}
          {status === "queued" && <Clock size={14} aria-label={t("sendingNote")} />}
          {status === "sent" && <CheckCheck size={16} aria-label={t("sentNote")} />}
          {status === "approved" && <CheckCheck size={16} className="text-tick" aria-label={t("st_approved")} />}
          {status === "draft" && <Check size={14} className="opacity-0" />}
        </span>
      </div>
      {status === "failed" && (
        <div className="mt-1 flex items-center justify-between gap-2 border-t border-black/10 pt-1.5">
          <span className="text-[12.5px] text-flag-red">{t("failedNote")}</span>
          <button type="button" onClick={onRetry} className="btn btn-outline min-h-9 px-3 text-[13px]">
            <RotateCw size={15} /> {t("retry")}
          </button>
        </div>
      )}
    </div>
  );
}
