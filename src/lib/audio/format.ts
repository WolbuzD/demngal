/**
 * Pick a recording format the browser supports.
 *  - Android Chrome: audio/webm (Opus)
 *  - iPhone Safari (iOS 14.3+): audio/mp4 (AAC)
 * The server converts everything to 16 kHz mono WAV later, so any of these is fine.
 */
export function pickMimeType(): string {
  if (typeof window === "undefined" || !("MediaRecorder" in window)) return "";
  const list = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4;codecs=mp4a.40.2",
    "audio/mp4",
    "audio/aac",
    "audio/ogg;codecs=opus",
  ];
  for (const t of list) {
    try {
      if (MediaRecorder.isTypeSupported?.(t)) return t;
    } catch {
      /* ignore */
    }
  }
  return ""; // let the browser choose
}

export function fileExtension(mime: string): string {
  if (mime.includes("webm")) return "webm";
  if (mime.includes("mp4") || mime.includes("aac")) return "m4a";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("wav")) return "wav";
  return "bin";
}

export type MicProblem = "insecure" | "unsupported" | "blocked" | null;

/** Can this page record at all? */
export function micSupport(): MicProblem {
  if (typeof window === "undefined") return null;
  if (!window.isSecureContext) return "insecure";
  if (!navigator.mediaDevices?.getUserMedia || !("MediaRecorder" in window)) return "unsupported";
  return null;
}

/** Quick sound-level check of a finished take. strict = Studio. */
export function takeQuality(levels: number[], strict = false): "ok" | "quiet" | "loud" {
  if (levels.length < 5) return "ok";
  const max = Math.max(...levels);
  const hot = levels.filter((v) => v >= 0.99).length / levels.length;
  if (max < (strict ? 0.25 : 0.15)) return "quiet";
  if (hot > (strict ? 0.04 : 0.12)) return "loud";
  return "ok";
}

/** Reduce many level readings to N bars for a voice-note waveform. */
export function toBars(levels: number[], n = 30): number[] {
  if (!levels.length) return Array.from({ length: n }, (_, i) => 0.25 + 0.2 * Math.abs(Math.sin(i * 1.7)));
  const out: number[] = [];
  const step = levels.length / n;
  let mx = 0;
  for (let i = 0; i < n; i++) {
    let m = 0;
    const a = Math.floor(i * step);
    const b = Math.max(a + 1, Math.floor((i + 1) * step));
    for (let j = a; j < b; j++) m = Math.max(m, levels[Math.min(j, levels.length - 1)] || 0);
    out.push(m);
    mx = Math.max(mx, m);
  }
  return out.map((v) => Math.max(0.12, mx ? v / mx : 0.12));
}
