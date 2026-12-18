import { rng } from "../util";

/** A short synthetic "voice" (WAV) used for demo recordings in the Experts chat. */
export function demoSound(seed: number, dur: number) {
  const r = rng(seed);
  const sr = 16000;
  const n = Math.floor(sr * dur);
  const f = 150 + r() * 110;
  const sy = 2 + r() * 2;
  const env = (t: number) =>
    Math.max(0, Math.sin(Math.PI * Math.min(1, t / Math.min(dur, 2)))) *
    Math.max(0, Math.sin(Math.PI * t * sy)) ** 0.6 *
    (t > dur - 0.3 ? (dur - t) / 0.3 : 1);
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  w(8, "WAVE");
  w(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, "data");
  v.setUint32(40, n * 2, true);
  const pcm = new Int16Array(buf, 44);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const s =
      env(t) *
      (Math.sin(2 * Math.PI * f * t) + 0.45 * Math.sin(2 * Math.PI * f * 2.01 * t) + 0.2 * Math.sin(2 * Math.PI * f * 3 * t)) *
      0.3;
    pcm[i] = Math.max(-1, Math.min(1, s)) * 32767;
  }
  return { blob: new Blob([buf], { type: "audio/wav" }), dur };
}
