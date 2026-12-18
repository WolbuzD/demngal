"use client";
/* Screen 15b: Studio chat. Opens with the separate voice consent; locked without it. */
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { ChatScreen } from "@/components/ChatScreen";
import { Gate } from "@/components/Gate";
import { ListenButton } from "@/components/ListenButton";
import { RecordingChat } from "@/components/RecordingChat";
import { Page } from "@/components/ui";
import { backend } from "@/lib/services";

export default function StudioPage() {
  return (
    <Gate need="app">
      <Studio />
    </Gate>
  );
}

function Studio() {
  const { t, lang, profile, setProfile } = useApp();
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!profile?.roles.includes("studio")) {
    return (
      <ChatScreen title={t("ch_studio")} icon="🎙">
        <Page>
          <p className="text-muted">{t("noRole")}</p>
        </Page>
      </ChatScreen>
    );
  }

  if (!profile.studioConsentAt) {
    return (
      <ChatScreen title={t("ch_studio")} icon="🎙">
        <div className="flex-1 overflow-y-auto bg-cream">
          <Page className="space-y-4">
            <h2 className="text-xl font-semibold">{t("studioConsentT")}</h2>
            <ListenButton id={"studio-consent-" + lang} text={t("studioConsentT") + ". " + t("studioConsent")} lang={lang} big />
            <p className="rounded-2xl border border-line bg-white p-4 text-[16px] leading-relaxed">{t("studioConsent")}</p>
            <label className="flex items-start gap-3">
              <input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--green)]" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span className="font-medium">{t("studioTick")}</span>
            </label>
            <button
              className="btn btn-primary w-full"
              disabled={!agree || busy}
              onClick={async () => {
                setBusy(true);
                setProfile(await backend.saveProfile({ studioConsentAt: new Date().toISOString() }));
              }}
            >
              {t("studioOpen")}
            </button>
          </Page>
        </div>
      </ChatScreen>
    );
  }

  return (
    <ChatScreen title={t("ch_studio")} icon="🎙">
      <RecordingChat chat="studio" />
    </ChatScreen>
  );
}
