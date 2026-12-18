"use client";
/* Screen 14: Help */
import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { Card, DemoBanner, LangSwitch, Page, TextLink, TopBar } from "@/components/ui";
import { config } from "@/lib/config";
import { steps } from "@/lib/i18n";

export default function HelpPage() {
  const { t, session } = useApp();
  return (
    <div className="screen bg-cream">
      <TopBar title={t("helpTitle")} back={true} right={<LangSwitch dark />} />
      <DemoBanner />
      <Page className="space-y-4">
        <Card>
          <h2 className="mb-1 font-semibold">{t("howT")}</h2>
          <p className="text-[15.5px] leading-relaxed">{t("how")}</p>
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold">{t("tipsT")}</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-[15.5px]">
            {steps(t("tips")).map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <p className="mt-3">
            <TextLink href="/help/microphone">{t("micHelpLink")}</TextLink>
          </p>
        </Card>
        <Card>
          <h2 className="mb-1 font-semibold">{t("contactT")}</h2>
          <p className="text-[15.5px]">{t("contact")}</p>
          <a className="mt-1 inline-block font-semibold text-green underline underline-offset-4" href={`mailto:${config.contactEmail}`}>
            {config.contactEmail}
          </a>
        </Card>
        {session && (
          <Card>
            <h2 className="mb-1 font-semibold">{t("privacyT")}</h2>
            <Link className="font-semibold text-green underline underline-offset-4" href="/consent">
              {t("privacyLink")}
            </Link>
          </Card>
        )}
      </Page>
    </div>
  );
}
