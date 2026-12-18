"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { nextStep, useApp } from "./AppProvider";
import { Splash } from "./ui";

type Need = "guest" | "session" | "consent" | "app";

/** Sends people to the right screen (log in, consent, about you…) before showing a page. */
export function Gate({ need, children }: { need: Need; children: React.ReactNode }) {
  const { ready, session, profile } = useApp();
  const router = useRouter();

  const ok = (() => {
    if (!ready) return false;
    switch (need) {
      case "guest":
        return !session;
      case "session":
        return !!session;
      case "consent":
        return !!session && !!profile?.consentAt;
      case "app":
        return nextStep(session, profile) === "/chats";
    }
  })();

  useEffect(() => {
    if (ready && !ok) router.replace(nextStep(session, profile));
  }, [ready, ok, session, profile, router]);

  if (!ok) return <Splash />;
  return <>{children}</>;
}
