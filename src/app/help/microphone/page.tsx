"use client";
/* Screen 11 as a page (linked from Help) */
import { useApp } from "@/components/AppProvider";
import { MicHelpContent } from "@/components/MicHelp";
import { DemoBanner, LangSwitch, Page, TopBar } from "@/components/ui";

export default function MicHelpPage() {
  const { t } = useApp();
  return (
    <div className="screen bg-cream">
      <TopBar title={t("micTitle")} back={true} right={<LangSwitch dark />} />
      <DemoBanner />
      <Page>
        <MicHelpContent />
      </Page>
    </div>
  );
}
