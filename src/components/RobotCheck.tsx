"use client";
/**
 * "Quick robot check" on the log-in screen.
 * Demo: a simple tick box. Real app: Cloudflare Turnstile (free; Supabase
 * Auth supports it). Set NEXT_PUBLIC_TURNSTILE_SITE_KEY and the Turnstile
 * widget is loaded instead; its token is sent with the code request.
 */
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { config } from "@/lib/config";
import { useApp } from "./AppProvider";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, o: { sitekey: string; language?: string; callback: (t: string) => void; "expired-callback"?: () => void }) => string;
    };
  }
}

export function RobotCheck({ onToken }: { onToken: (token: string | null) => void }) {
  const { t, lang } = useApp();
  const [checked, setChecked] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!config.turnstileSiteKey || !loaded || !box.current || !window.turnstile) return;
    window.turnstile.render(box.current, {
      sitekey: config.turnstileSiteKey,
      language: lang,
      callback: (tok) => onToken(tok),
      "expired-callback": () => onToken(null),
    });
  }, [loaded, lang, onToken]);

  if (config.turnstileSiteKey) {
    return (
      <>
        <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onLoad={() => setLoaded(true)} />
        <div ref={box} />
      </>
    );
  }

  return (
    <label className="opt flex cursor-pointer items-center gap-3">
      <input
        type="checkbox"
        className="h-6 w-6 accent-[var(--green)]"
        checked={checked}
        onChange={(e) => {
          setChecked(e.target.checked);
          onToken(e.target.checked ? "demo" : null);
        }}
      />
      <span className="font-medium">{t("robotCheck")}</span>
    </label>
  );
}
