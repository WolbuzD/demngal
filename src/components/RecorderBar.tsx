"use client";
/*
 * Screen 9: Recorder bar at the bottom of a chat.
 *  - Tap the mic to start, tap again to stop.
 *  - Or hold the mic while speaking and release to stop.
 *  - Live volume meter, timer, and "too quiet / too loud" warnings.
 *  - After a take: Redo / Send (the take itself is shown as a bubble above).
 */
import { Mic, RotateCcw, Send, Square, X } from "lucide-react";
import { useRef, useState } from "react";
import type { MicProblem } from "@/lib/audio/format";
import { stopAll } from "@/lib/audio/player";
import { useRecorder, type RecNotice, type Take } from "@/lib/audio/useRecorder";
import { fmtTime } from "@/lib/util";
import { useApp } from "./AppProvider";
import { MicHelpSheet } from "./MicHelp";

export function RecorderBar({
  maxSeconds,
  disabled,
  hasDraft,
  onTake,
  onNotice,
  onRedo,
  onSend,
  sendDisabled,
}: {
  maxSeconds: number;
  disabled: boolean;
  hasDraft: boolean;
  onTake: (t: Take) => void;
  onNotice: (n: RecNotice) => void;
  onRedo: () => void;
  onSend: () => void;
  sendDisabled?: boolean;
}) {
  const { t } = useApp();
  const [problem, setProblem] = useState<MicProblem>(null);
  const rec = useRecorder({ maxSeconds, onTake, onNotice, onProblem: setProblem });
  const press = useRef<{ at: number; stoppedOnDown: boolean }>({ at: 0, stoppedOnDown: false });
  const [holding, setHolding] = useState(false);

  const begin = () => {
    stopAll(); // stop any prompt audio or voice note first
    void rec.start();
  };

  const onDown = (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (rec.state === "recording") {
      press.current = { at: 0, stoppedOnDown: true };
      rec.stop();
      return;
    }
    press.current = { at: performance.now(), stoppedOnDown: false };
    setHolding(true);
    begin();
  };
  const onUp = () => {
    setHolding(false);
    rec.nudge();
    // held longer than 0.6 s = "hold to talk": release stops
    if (!press.current.stoppedOnDown && press.current.at && performance.now() - press.current.at > 600 && rec.state === "recording") {
      rec.stop();
    }
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (rec.state === "recording") rec.stop();
    else if (!disabled) begin();
  };

  const recording = rec.state === "recording";
  const meter = rec.levels.length ? rec.levels : Array(26).fill(0);

  return (
    <div className="safe-bottom border-t border-line bg-white">
      <div className="mx-auto max-w-2xl px-3 pt-2">
        {recording && rec.warn && (
          <p role="status" className="mb-2 rounded-xl bg-flag-yellow/30 px-3 py-1.5 text-center text-[14px] font-medium">
            {rec.warn === "quiet" ? t("tooQuiet") : t("tooLoud")}
          </p>
        )}

        {hasDraft && !recording ? (
          <div className="flex items-center gap-2 pb-1">
            <button type="button" onClick={onRedo} className="btn btn-outline flex-1">
              <RotateCcw size={18} /> {t("redo")}
            </button>
            <button type="button" onClick={onSend} disabled={sendDisabled} className="btn btn-primary flex-[1.4]">
              <Send size={18} /> {t("send")}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3 pb-1">
            <div className="min-w-0 flex-1">
              {recording ? (
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5 font-mono text-[15px] font-semibold text-flag-red">
                    <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-flag-red" />
                    {fmtTime(rec.elapsed)}
                    {maxSeconds > 0 && <span className="font-normal text-muted">/ {fmtTime(maxSeconds)}</span>}
                  </span>
                  <div className="flex h-8 flex-1 items-center gap-[2px]" aria-hidden="true">
                    {meter.map((v: number, i: number) => (
                      <span
                        key={i}
                        className="flex-1 rounded-full"
                        style={{
                          height: Math.max(8, v * 100) + "%",
                          background: v >= 0.99 ? "var(--red)" : v < 0.06 ? "#c9c2b0" : "var(--green)",
                        }}
                      />
                    ))}
                  </div>
                  <button type="button" onClick={() => rec.stop(true)} aria-label={t("cancelRec")} className="flex h-10 w-10 items-center justify-center rounded-full text-muted">
                    <X size={22} />
                  </button>
                </div>
              ) : (
                <p className="text-[14.5px] text-muted">
                  {rec.state === "starting" ? t("starting") : disabled ? "…" : t("tapToRecord")}
                </p>
              )}
              {recording && <p className="mt-0.5 text-[12.5px] text-muted">{holding ? t("recRelease") : t("recTapStop")}</p>}
            </div>
            <button
              type="button"
              aria-label={recording ? t("recTapStop") : t("tapOrHold")}
              aria-pressed={recording}
              disabled={disabled && !recording}
              onPointerDown={onDown}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onKeyDown={onKey}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: "none", WebkitTouchCallout: "none", userSelect: "none", WebkitUserSelect: "none" }}
              className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-white shadow-md transition ${
                recording ? "rec-ring scale-110 bg-flag-red" : "bg-green"
              } disabled:opacity-40`}
            >
              {recording ? <Square size={24} fill="currentColor" /> : <Mic size={28} />}
            </button>
          </div>
        )}
      </div>
      {problem && (
        <MicHelpSheet
          problem={problem}
          onClose={() => setProblem(null)}
          onRetry={() => {
            setProblem(null);
            begin();
          }}
        />
      )}
    </div>
  );
}
