"use client";
/**
 * One shared audio player for the whole app, so only one thing plays at a
 * time (a prompt, my voice note, or an Expert recording).
 *
 * Prompt read-aloud: plays the pre-made audio file (Google Cloud TTS or a
 * human recording) when the prompt has one; otherwise falls back to the
 * best voice on the phone, as in the prototype.
 */
import { useSyncExternalStore } from "react";
import type { Lang } from "../types";

export interface PlayerState {
  id: string | null;
  status: "idle" | "playing" | "paused";
  progress: number; // 0..1
}

let state: PlayerState = { id: null, status: "idle", progress: 0 };
const subs = new Set<() => void>();
let audio: HTMLAudioElement | null = null;
let objectUrl: string | null = null;
let usingSpeech = false;

function set(s: Partial<PlayerState>) {
  state = { ...state, ...s };
  subs.forEach((f) => f());
}

function getAudioEl(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio();
    audio.preload = "auto";
    audio.addEventListener("timeupdate", () => {
      if (audio && audio.duration && isFinite(audio.duration)) set({ progress: audio.currentTime / audio.duration });
    });
    audio.addEventListener("ended", () => set({ status: "idle", progress: 0, id: null }));
    audio.addEventListener("error", () => set({ status: "idle", progress: 0, id: null }));
  }
  return audio;
}

export function stopAll() {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* ignore */
  }
  usingSpeech = false;
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
  }
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
  if (state.id !== null) set({ id: null, status: "idle", progress: 0 });
}

/** A tiny silent WAV. Playing it inside the tap "unlocks" the audio element on iPhone,
 *  so the real audio can start after we load it from storage (async). */
let silent: string | null = null;
function silentUrl(): string {
  if (silent) return silent;
  const n = 800;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o: number, str: string) => {
    for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i));
  };
  w(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  w(8, "WAVE");
  w(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true);
  v.setUint32(28, 32000, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, "data");
  v.setUint32(40, n * 2, true);
  silent = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  return silent;
}

/** Play a Blob or URL. Tapping the same id again pauses / resumes. */
export async function toggleAudio(id: string, src: Blob | string | (() => Promise<Blob | string | null>)) {
  if (state.id === id && !usingSpeech) {
    const a = getAudioEl();
    if (state.status === "playing") {
      a.pause();
      set({ status: "paused" });
    } else {
      await a.play().catch(() => undefined);
      set({ status: "playing" });
    }
    return;
  }
  stopAll();
  const a = getAudioEl();
  set({ id, status: "playing", progress: 0 });
  if (typeof src === "function") {
    // unlock inside the tap (iPhone), then load the real audio
    a.src = silentUrl();
    a.play().catch(() => undefined);
  }
  const real = typeof src === "function" ? await src() : src;
  if (!real || state.id !== id) {
    if (state.id === id) set({ id: null, status: "idle" });
    return;
  }
  if (typeof real === "string") a.src = real;
  else {
    objectUrl = URL.createObjectURL(real);
    a.src = objectUrl;
  }
  try {
    await a.play();
  } catch {
    set({ id: null, status: "idle" });
  }
}

export function restart(id: string, src: Blob | string | (() => Promise<Blob | string | null>)) {
  if (state.id === id && !usingSpeech && audio) {
    audio.currentTime = 0;
    void audio.play();
    set({ status: "playing" });
    return;
  }
  stopAll();
  void toggleAudio(id, src);
}

/* ---------- phone voice fallback ---------- */
const GOOD: Record<Lang, RegExp> = {
  fr: /am[ée]lie|thomas|audrey|aur[ée]lie|denise|henri|vivienne|remy|eloise|marie|julie/i,
  en: /samantha|ava|allison|daniel|karen|serena|aria|jenny|guy|libby|sonia|ryan|zoe|evan|nathan/i,
};
const BAD = /compact|eloquence|novelty|whisper|bad news|good news|zarvox|trinoids|bells|boing|bubbles|cellos|organ|superstar|wobble|jester|albert|fred|junior|ralph|kathy|grandma|grandpa|rocko|shelley|flo|reed|sandy/i;

function score(v: SpeechSynthesisVoice, lang: Lang): number {
  const L = (v.lang || "").replace("_", "-").toLowerCase();
  if (!L.startsWith(lang)) return -1;
  let sc = L === (lang === "fr" ? "fr-fr" : "en-us") ? 30 : lang === "en" && L === "en-gb" ? 24 : 15;
  if (/natural|neural|online/i.test(v.name)) sc += 45;
  if (/premium|enhanced/i.test(v.name)) sc += 40;
  if (/google/i.test(v.name)) sc += 30;
  if (GOOD[lang].test(v.name)) sc += 20;
  if (BAD.test(v.name)) sc -= 60;
  return sc;
}

function bestVoice(lang: Lang): SpeechSynthesisVoice | null {
  try {
    const list = window.speechSynthesis.getVoices().filter((v) => score(v, lang) >= 0);
    list.sort((a, b) => score(b, lang) - score(a, lang));
    return list[0] ?? null;
  } catch {
    return null;
  }
}

function speak(id: string, text: string, lang: Lang): boolean {
  try {
    const s = window.speechSynthesis;
    if (!s) return false;
    const u = new SpeechSynthesisUtterance(text);
    const v = bestVoice(lang);
    u.lang = v?.lang ?? (lang === "fr" ? "fr-FR" : "en-US");
    if (v) u.voice = v;
    u.rate = 0.85;
    u.onend = u.onerror = () => {
      if (state.id === id) set({ id: null, status: "idle" });
    };
    usingSpeech = true;
    set({ id, status: "playing", progress: 0 });
    s.speak(u);
    return true;
  } catch {
    return false;
  }
}

/**
 * Listen button for a prompt: audio file if there is one, else phone voice.
 * Phone voices cannot pause reliably, so for them a second tap stops.
 */
export function togglePrompt(id: string, text: string, lang: Lang, url?: string) {
  if (url) return void toggleAudio(id, url);
  if (state.id === id) return stopAll();
  stopAll();
  speak(id, text, lang);
}

export function replayPrompt(id: string, text: string, lang: Lang, url?: string) {
  if (url) return restart(id, url);
  stopAll();
  speak(id, text, lang);
}

if (typeof window !== "undefined") {
  try {
    window.speechSynthesis?.getVoices();
    window.speechSynthesis?.addEventListener?.("voiceschanged", () => undefined);
  } catch {
    /* ignore */
  }
}

const SERVER: PlayerState = { id: null, status: "idle", progress: 0 };
export function usePlayer(): PlayerState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
    () => SERVER,
  );
}
