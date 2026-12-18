"use client";
import type { ReportReason } from "@/lib/types";
import { useApp } from "./AppProvider";
import { Sheet } from "./ui";

const REASONS: ReportReason[] = ["translation", "unclear", "offensive", "not_used", "picture"];

export function ReportSheet({ isPicture, onPick, onClose }: { isPicture: boolean; onPick: (r: ReportReason) => void; onClose: () => void }) {
  const { t } = useApp();
  return (
    <Sheet title={t("reportTitle")} onClose={onClose}>
      <div className="grid gap-2 pb-3">
        {REASONS.filter((r) => r !== "picture" || isPicture).map((r) => (
          <button key={r} className="opt" onClick={() => onPick(r)}>
            {t(`rr_${r}`)}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
