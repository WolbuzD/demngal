"use client";
import { useSyncExternalStore } from "react";
import { useApp } from "./AppProvider";

function subscribe(f: () => void) {
  window.addEventListener("online", f);
  window.addEventListener("offline", f);
  return () => {
    window.removeEventListener("online", f);
    window.removeEventListener("offline", f);
  };
}

export function useOnline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}

export function OfflineBanner() {
  const { t } = useApp();
  const online = useOnline();
  if (online) return null;
  return <p className="bg-amber px-3 py-2 text-center text-[13.5px] font-medium text-white">{t("offlineBanner")}</p>;
}
