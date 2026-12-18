"use client";
/**
 * Screen 10 "Sending": every recording is first saved on the phone
 * (IndexedDB), then uploaded. On a weak network the upload fails, the
 * recording stays saved, and we retry when the phone is back online, when
 * the app opens again, or when the person taps Retry.
 */
import { useSyncExternalStore } from "react";
import { deleteAudio, getAudio, putAudio } from "./idb";
import { backend } from "./services";
import type { Recording } from "./types";
import { ls } from "./util";

export interface OutItem extends Recording {
  progress: number;
}

const KEY = "outbox";
let items: OutItem[] = [];
let loaded = false;
let flushing = false;
const subs = new Set<() => void>();
const listeners = new Set<(r: Recording) => void>();

function emit() {
  items = [...items];
  ls.set(KEY, items.map((i) => ({ ...i, progress: 0, upload: i.upload === "sending" ? "queued" : i.upload })));
  subs.forEach((f) => f());
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  items = ls.get<OutItem[]>(KEY, []);
  window.addEventListener("online", () => void flush());
}

/** Called once a recording reached the server. */
export function onUploaded(f: (r: Recording) => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}

export async function enqueue(rec: Recording, audio: Blob) {
  load();
  await putAudio("out_" + rec.id, audio);
  items.push({ ...rec, upload: "queued", progress: 0 });
  emit();
  void flush();
}

export async function retry(id?: string) {
  load();
  items.forEach((i) => {
    if ((!id || i.id === id) && i.upload === "failed") i.upload = "queued";
  });
  emit();
  await flush();
}

export async function flush() {
  load();
  if (flushing) return;
  flushing = true;
  try {
    for (const it of items.filter((i) => i.upload === "queued")) {
      const audio = await getAudio("out_" + it.id);
      if (!audio) {
        items = items.filter((i) => i.id !== it.id);
        emit();
        continue;
      }
      it.upload = "sending";
      it.progress = 0;
      emit();
      try {
        await backend.uploadRecording({ ...it, upload: "sent" }, audio, (p) => {
          it.progress = p;
          emit();
        });
        items = items.filter((i) => i.id !== it.id);
        await deleteAudio("out_" + it.id);
        emit();
        listeners.forEach((f) => f({ ...it, upload: "sent" }));
      } catch {
        it.upload = "failed";
        emit();
      }
    }
  } finally {
    flushing = false;
  }
}

export function getOutAudio(id: string) {
  return getAudio("out_" + id);
}

export async function removeFromOutbox(id: string) {
  load();
  items = items.filter((i) => i.id !== id);
  await deleteAudio("out_" + id);
  emit();
}

export function clearOutbox() {
  items = [];
  emit();
}

const EMPTY: OutItem[] = [];
export function useOutbox(): OutItem[] {
  return useSyncExternalStore(
    (f) => {
      load();
      subs.add(f);
      return () => subs.delete(f);
    },
    () => {
      load();
      return items;
    },
    () => EMPTY,
  );
}
