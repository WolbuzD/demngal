"use client";
/**
 * Holds what every screen needs: language (EN | FR), the logged-in session
 * and the profile. Screens read it with useApp().
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { makeT, type TFn } from "@/lib/i18n";
import { flush } from "@/lib/outbox";
import { backend } from "@/lib/services";
import type { Lang, Profile, Session } from "@/lib/types";
import { ls } from "@/lib/util";

interface AppCtx {
  ready: boolean;
  lang: Lang;
  setLang: (l: Lang) => void;
  t: TFn;
  session: Session | null;
  profile: Profile | null;
  refresh: () => Promise<{ session: Session | null; profile: Profile | null }>;
  setProfile: (p: Profile | null) => void;
}

const Ctx = createContext<AppCtx | null>(null);

function initialLang(): Lang {
  const saved = ls.get<Lang | null>("lang", null);
  if (saved === "en" || saved === "fr") return saved;
  try {
    return navigator.language?.toLowerCase().startsWith("en") ? "en" : "fr";
  } catch {
    return "fr";
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [lang, setLangState] = useState<Lang>("fr");
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const refresh = useCallback(async () => {
    const s = await backend.getSession();
    const p = s ? await backend.getProfile() : null;
    setSession(s);
    setProfile(p);
    return { session: s, profile: p };
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the saved language once, after hydration
    setLangState(initialLang());
    void refresh().then(({ session }) => {
      setReady(true);
      if (session) void flush(); // send anything left from last time
    });
  }, [refresh]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback(
    (l: Lang) => {
      setLangState(l);
      ls.set("lang", l);
      if (profile && profile.uiLang !== l) void backend.saveProfile({ uiLang: l }).then(setProfile);
    },
    [profile],
  );

  const value = useMemo<AppCtx>(
    () => ({ ready, lang, setLang, t: makeT(lang), session, profile, refresh, setProfile }),
    [ready, lang, setLang, session, profile, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}

/** Where should this person be right now? */
export function nextStep(session: Session | null, profile: Profile | null): string {
  if (!session) return "/";
  if (!profile?.consentAt) return "/consent";
  if (!profile.nickname) return "/about-you";
  return "/chats";
}
