"use client";
/* Screen 11: Microphone help (shown in a sheet when the mic is blocked, and as a page from Help). */
import type { MicProblem } from "@/lib/audio/format";
import { useApp } from "./AppProvider";
import { Card, Sheet, StepList } from "./ui";

export function MicHelpContent({ problem = "blocked" }: { problem?: MicProblem }) {
  const { t } = useApp();
  if (problem === "insecure") return <p className="pb-4 text-[16px]">{t("micInsecure")}</p>;
  if (problem === "unsupported") return <p className="pb-4 text-[16px]">{t("micUnsupported")}</p>;
  return (
    <div className="space-y-3 pb-4">
      <p className="text-[16px]">{t("micBody")}</p>
      <Card>
        <h3 className="mb-2 font-semibold">{t("micIphone")}</h3>
        <StepList text={t("micIphoneSteps")} />
      </Card>
      <Card>
        <h3 className="mb-2 font-semibold">{t("micAndroid")}</h3>
        <StepList text={t("micAndroidSteps")} />
      </Card>
    </div>
  );
}

export function MicHelpSheet({ problem, onClose, onRetry }: { problem: MicProblem; onClose: () => void; onRetry: () => void }) {
  const { t } = useApp();
  return (
    <Sheet title={t("micTitle")} onClose={onClose}>
      <MicHelpContent problem={problem} />
      {problem === "blocked" && (
        <button className="btn btn-primary mb-2 w-full" onClick={onRetry}>
          {t("tryAgain")}
        </button>
      )}
    </Sheet>
  );
}
