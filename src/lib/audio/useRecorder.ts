"use client";
/**
 * Microphone recorder that works on iPhone Safari and Android Chrome.
 *
 * Why it is written this way:
 *  - getUserMedia + MediaRecorder must start from a tap (user gesture), on https.
 *  - iPhone records audio/mp4, Android audio/webm: we ask the browser what it supports.
 *  - The AudioContext (for the volume meter) is created inside the tap too,
 *    otherwise iPhone keeps it "suspended" and the meter stays flat.
 *  - We stop every microphone track at the end, so the phone's red/orange
 *    "mic in use" indicator goes away.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { micSupport, pickMimeType, type MicProblem } from "./format";

export interface Take {
  blob: Blob;
  durationSec: number;
  levels: number[]; // 10 readings per second, 0..1
  mime: string;
}

export type RecState = "idle" | "starting" | "recording";
export type RecWarn = "quiet" | "loud" | null;
export type RecNotice = "tooShort" | "nothingRecorded" | "maxReached";

interface Options {
  maxSeconds: number;
  onTake: (t: Take) => void;
  onProblem: (p: Exclude<MicProblem, null>) => void;
  onNotice: (n: RecNotice) => void;
}

interface Live {
  mr: MediaRecorder;
  stream: MediaStream;
  ac: AudioContext | null;
  chunks: Blob[];
  levels: number[];
  t0: number;
  iv: ReturnType<typeof setInterval> | null;
  mime: string;
  cancelled: boolean;
  stopping: boolean;
  dur: number;
}

const MIN_SECONDS = 0.6;

export function useRecorder(opts: Options) {
  const [state, setState] = useState<RecState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [warn, setWarn] = useState<RecWarn>(null);
  const live = useRef<Live | null>(null);
  const acRef = useRef<AudioContext | null>(null);
  const stateRef = useRef<RecState>("idle");
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });

  const setS = (s: RecState) => {
    stateRef.current = s;
    setState(s);
  };

  const finish = useCallback(() => {
    const r = live.current;
    if (!r) return;
    r.stream.getTracks().forEach((t) => t.stop());
    try {
      void r.ac?.close();
    } catch {
      /* ignore */
    }
    if (r.iv) clearInterval(r.iv);
    live.current = null;
    if (!r.dur) r.dur = (performance.now() - r.t0) / 1000;
    setS("idle");
    setElapsed(0);
    setLevels([]);
    setWarn(null);
    if (r.cancelled) return;
    if (r.dur < MIN_SECONDS) return optsRef.current.onNotice("tooShort");
    const type = r.chunks[0]?.type || r.mime || "audio/mp4";
    const blob = new Blob(r.chunks, { type });
    if (!blob.size) return optsRef.current.onNotice("nothingRecorded");
    optsRef.current.onTake({ blob, durationSec: r.dur, levels: r.levels, mime: type });
  }, []);

  const stop = useCallback(
    (cancel = false) => {
      const r = live.current;
      if (!r || r.stopping) return;
      r.stopping = true;
      r.cancelled = cancel;
      r.dur = (performance.now() - r.t0) / 1000;
      if (r.iv) clearInterval(r.iv);
      try {
        if (r.mr.state !== "inactive") r.mr.stop();
        else finish();
      } catch {
        finish();
      }
    },
    [finish],
  );

  const start = useCallback(async () => {
    if (stateRef.current !== "idle") return;
    const problem = micSupport();
    if (problem) return optsRef.current.onProblem(problem);

    // Create the AudioContext inside the tap (iPhone rule).
    let ac: AudioContext | null = null;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ac = new AC();
      acRef.current = ac;
      void ac.resume?.();
    } catch {
      ac = null;
    }

    setS("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true },
      });
    } catch {
      try {
        void ac?.close();
      } catch {
        /* ignore */
      }
      setS("idle");
      return optsRef.current.onProblem("blocked");
    }

    const mime = pickMimeType();
    let mr: MediaRecorder;
    try {
      mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    } catch {
      mr = new MediaRecorder(stream);
    }

    let analyser: AnalyserNode | null = null;
    let buf: Uint8Array<ArrayBuffer> | null = null;
    try {
      if (ac) {
        const src = ac.createMediaStreamSource(stream);
        analyser = ac.createAnalyser();
        analyser.fftSize = 1024;
        src.connect(analyser);
        buf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      }
    } catch {
      analyser = null;
    }

    const r: Live = {
      mr, stream, ac, chunks: [], levels: [], t0: performance.now(), iv: null,
      mime: mr.mimeType || mime, cancelled: false, stopping: false, dur: 0,
    };
    live.current = r;
    mr.ondataavailable = (e) => {
      if (e.data && e.data.size) r.chunks.push(e.data);
    };
    mr.onstop = finish;

    const max = optsRef.current.maxSeconds;
    r.iv = setInterval(() => {
      let v = 0.15 + Math.random() * 0.15;
      let real = false;
      if (analyser && buf && r.ac?.state === "running") {
        analyser.getByteTimeDomainData(buf);
        let s = 0;
        for (let i = 0; i < buf.length; i++) {
          const x = (buf[i] - 128) / 128;
          s += x * x;
        }
        v = Math.min(1, Math.sqrt(s / buf.length) * 4);
        real = true;
      }
      r.levels.push(v);
      const el = (performance.now() - r.t0) / 1000;
      setElapsed(el);
      setLevels(r.levels.slice(-26));
      if (real) {
        const last = r.levels.slice(-15);
        const hot = r.levels.slice(-5).every((x) => x >= 0.99);
        if (el > 2.5 && Math.max(...last) < 0.06) setWarn("quiet");
        else if (hot) setWarn("loud");
        else setWarn(null);
      }
      if (max > 0 && el >= max) {
        optsRef.current.onNotice("maxReached");
        stop(false);
      }
    }, 100);

    mr.start();
    r.t0 = performance.now();
    setS("recording");
  }, [finish, stop]);

  /** Call from pointerup/touchend: on iPhone only those count as a "real" tap for audio. */
  const nudge = useCallback(() => {
    const ac = acRef.current;
    if (ac && ac.state === "suspended") void ac.resume().catch(() => undefined);
  }, []);

  // Release the mic if the screen is left while recording.
  useEffect(() => () => stop(true), [stop]);

  return { state, elapsed, levels, warn, start, stop, nudge };
}
