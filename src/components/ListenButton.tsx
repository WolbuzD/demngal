"use client";
/* "Listen" button: plays the prompt's audio file, or the phone voice if there is none. Second tap pauses/stops. */
import { Pause, RotateCcw, Volume2 } from "lucide-react";
import { replayPrompt, togglePrompt, usePlayer } from "@/lib/audio/player";
import type { Lang } from "@/lib/types";
import { useApp } from "./AppProvider";

export function ListenButton({
  id,
  text,
  lang,
  url,
  big = false,
  withReplay = true,
}: {
  id: string;
  text: string;
  lang: Lang;
  url?: string;
  big?: boolean;
  withReplay?: boolean;
}) {
  const { t } = useApp();
  const p = usePlayer();
  const active = p.id === id && p.status === "playing";
  return (
    <span className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => togglePrompt(id, text, lang, url)}
        aria-pressed={active}
        className={`btn ${big ? "min-h-14 px-6 text-[17px]" : "min-h-10 px-4 text-[14.5px]"} ${active ? "btn-primary" : "btn-outline"}`}
      >
        {active ? <Pause size={big ? 22 : 18} /> : <Volume2 size={big ? 22 : 18} />}
        {active ? t("pause") : t("listen")}
      </button>
      {withReplay && p.id === id && (
        <button
          type="button"
          aria-label={t("replay")}
          onClick={() => replayPrompt(id, text, lang, url)}
          className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-green text-green"
        >
          <RotateCcw size={18} />
        </button>
      )}
    </span>
  );
}
