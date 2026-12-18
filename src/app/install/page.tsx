"use client";
/* Screen 6: Add to home screen (iPhone + Android steps). Can be skipped. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Download } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Gate } from "@/components/Gate";
import { Card, DemoBanner, LangSwitch, Mark, Page, StepList, TopBar } from "@/components/ui";

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function InstallPage() {
  return (
    <Gate need="app">
      <Install />
    </Gate>
  );
}

function Install() {
  const { t } = useApp();
  const [bip, setBip] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [os, setOs] = useState<"ios" | "android" | "other">("other");

  useEffect(() => {
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the device type once after hydration
    setOs(ios ? "ios" : /Android/.test(ua) ? "android" : "other");
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    const onBip = (e: Event) => {
      e.preventDefault();
      setBip(e as BIPEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const iphone = (
    <Card key="ios">
      <h2 className="mb-2 font-semibold">{t("installIphone")}</h2>
      <StepList text={t("installIphoneSteps")} />
    </Card>
  );
  const android = (
    <Card key="android">
      <h2 className="mb-2 font-semibold">{t("installAndroid")}</h2>
      {bip && (
        <button
          className="btn btn-primary mb-3 w-full"
          onClick={async () => {
            await bip.prompt();
            const c = await bip.userChoice;
            if (c.outcome === "accepted") setInstalled(true);
            setBip(null);
          }}
        >
          <Download size={20} /> {t("installNow")}
        </button>
      )}
      <StepList text={t("installAndroidSteps")} />
    </Card>
  );

  return (
    <div className="screen bg-cream">
      <TopBar title={t("installTitle")} right={<LangSwitch dark />} />
      <DemoBanner />
      <Page className="space-y-4">
        <div className="flex items-center gap-3">
          <Mark className="h-16 w-16 rounded-2xl bg-cream" />
          <p className="text-[16px]">{t("installSub")}</p>
        </div>
        {installed ? (
          <Card className="flex items-center gap-3">
            <CheckCircle2 className="text-green" /> {t("installed")}
          </Card>
        ) : os === "android" ? (
          [android, iphone]
        ) : (
          [iphone, android]
        )}
        <Link href="/chats" className="btn btn-primary w-full">
          {installed ? t("continue") : t("skipForNow")}
        </Link>
      </Page>
    </div>
  );
}
