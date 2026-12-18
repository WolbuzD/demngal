"use client";
/* Screen 4: Consent (approved text, EN + FR). Also reachable from Help to read again. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { nextStep, useApp } from "@/components/AppProvider";
import { Gate } from "@/components/Gate";
import { ListenButton } from "@/components/ListenButton";
import { DemoBanner, ErrorText, LangSwitch, Page, TopBar } from "@/components/ui";
import { stopAll } from "@/lib/audio/player";
import { config } from "@/lib/config";
import type { TKey } from "@/lib/i18n";
import { backend } from "@/lib/services";

const SECTIONS: [TKey, TKey][] = [
  ["cAskT", "cAsk"],
  ["cKeepT", "cKeep"],
  ["cUseT", "cUse"],
  ["cHearT", "cHear"],
  ["cWhereT", "cWhere"],
  ["cShareT", "cShare"],
  ["cChoiceT", "cChoice"],
];

export default function ConsentPage() {
  return (
    <Gate need="session">
      <Consent />
    </Gate>
  );
}

function Consent() {
  const { t, lang, profile, setProfile, session } = useApp();
  const router = useRouter();
  const already = !!profile?.consentAt;
  const [adult, setAdult] = useState(false);
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const fullText = [t("consentTitle"), t("consentIntro"), ...SECTIONS.flatMap(([a, b]) => [t(a), t(b)])].join(". ");

  const accept = async () => {
    if (!adult || !agree) return setErr(t("consentNeedBoth"));
    setBusy(true);
    stopAll();
    const p = await backend.saveProfile({ consentAt: new Date().toISOString(), uiLang: lang });
    setProfile(p);
    router.replace(nextStep(session, p));
  };

  return (
    <div className="screen bg-cream">
      <TopBar title={t("consentTitle")} back={already ? true : undefined} right={<LangSwitch dark />} />
      <DemoBanner />
      <Page className="pb-40">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {/* Real app: a pre-made audio file per language (e.g. /audio/consent-fr.mp3). Phone voice until then. */}
          <ListenButton id={"consent-" + lang} text={fullText} lang={lang} big />
          <span className="text-sm text-muted">{t("consentListenHint")}</span>
        </div>
        <article className="space-y-4 rounded-2xl border border-line bg-white p-4 text-[16px] leading-relaxed">
          <p>{t("consentIntro")}</p>
          {SECTIONS.map(([h, b]) => (
            <section key={h}>
              <h2 className="font-semibold">{t(h)}</h2>
              <p>{t(b)}</p>
            </section>
          ))}
          <p>
            <span className="font-semibold">{t("cQuestionsT")}</span>{" "}
            <a className="text-green underline" href={`mailto:${config.contactEmail}`}>
              {config.contactEmail}
            </a>
          </p>
        </article>
      </Page>
      {!already && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 border-t border-line bg-white">
          <div className="mx-auto max-w-2xl space-y-2 px-4 pt-3">
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" className="h-6 w-6 shrink-0 accent-[var(--green)]" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
              <span className="font-medium">{t("tick18")}</span>
            </label>
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" className="h-6 w-6 shrink-0 accent-[var(--green)]" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span className="font-medium">{t("tickAgree")}</span>
            </label>
            <ErrorText>{err}</ErrorText>
            <button className="btn btn-primary w-full" disabled={busy} onClick={accept}>
              {t("continue")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
