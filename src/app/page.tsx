"use client";
/* Screen 1: Welcome */
import Link from "next/link";
import { Gate } from "@/components/Gate";
import { useApp } from "@/components/AppProvider";
import { DemoBanner, LangSwitch, Logo } from "@/components/ui";

export default function WelcomePage() {
  return (
    <Gate need="guest">
      <Welcome />
    </Gate>
  );
}

function Welcome() {
  const { t } = useApp();
  return (
    <div className="screen safe-top flex flex-col bg-cream">
      <DemoBanner />
      <div className="flex justify-end p-3">
        <LangSwitch />
      </div>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 text-center">
        <Logo className="h-auto w-64 max-w-full" />
        <p className="mt-6 text-[17px] leading-relaxed text-ink">{t("welcomeLine")}</p>
      </main>
      <div className="safe-bottom mx-auto flex w-full max-w-md flex-col gap-3 px-6 pb-6">
        <Link href="/login" className="btn btn-primary w-full text-[17px]">
          {t("start")}
        </Link>
        <Link href="/login" className="btn btn-ghost w-full">
          {t("haveAccount")}
        </Link>
      </div>
    </div>
  );
}
