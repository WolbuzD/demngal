"use client";
/* A6 Settings: AI draft model names, daily goal, invite text, trusted-expert spot-check share. */
import { useEffect, useState } from "react";
import { H1, Panel } from "@/components/admin/ui";
import type { AdminSettings } from "@/lib/admin/types";
import { adminBackend } from "@/lib/services/admin";

export default function SettingsPage() {
  const [s, setS] = useState<AdminSettings | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    void adminBackend.getSettings().then(setS);
  }, []);
  if (!s) return null;
  const set = (p: Partial<AdminSettings>) => {
    setSaved(false);
    setS({ ...s, ...p });
  };
  return (
    <div className="max-w-2xl">
      <H1 sub="Changes here need no code change.">Settings</H1>
      <Panel className="space-y-4">
        <label className="block">
          <span className="text-[13px] font-semibold">Main AI draft model</span>
          <input className="field" value={s.asrMainModel} onChange={(e) => set({ asrMainModel: e.target.value })} />
          <span className="text-[12px] text-muted">Today facebook/mms-1b-all + ful adapter. Put our fine-tuned model here when it is better.</span>
        </label>
        <label className="block">
          <span className="text-[13px] font-semibold">Second model (&quot;Try other model&quot;)</span>
          <input className="field" value={s.asrSecondModel} onChange={(e) => set({ asrSecondModel: e.target.value })} />
        </label>
        <label className="block">
          <span className="text-[13px] font-semibold">Daily goal (recordings per day)</span>
          <input className="field w-32" type="number" min={1} max={200} value={s.dailyGoal} onChange={(e) => set({ dailyGoal: Math.max(1, Number(e.target.value) || 1) })} />
        </label>
        <label className="block">
          <span className="text-[13px] font-semibold">Trusted Expert spot-check share</span>
          <select className="field w-32" value={s.spotCheckShare} onChange={(e) => set({ spotCheckShare: Number(e.target.value) })}>
            {[0.05, 0.1, 0.15, 0.2, 0.3, 0.5, 1].map((v) => (
              <option key={v} value={v}>
                {Math.round(v * 100)}%
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-[13px] font-semibold">Invite text (for WhatsApp / Facebook)</span>
          <textarea className="field min-h-28 py-2" value={s.inviteText} onChange={(e) => set({ inviteText: e.target.value })} />
          <button className="mt-1 text-[13px] font-semibold text-green underline" onClick={() => void navigator.clipboard?.writeText(s.inviteText)}>
            Copy invite text
          </button>
        </label>
        <div className="flex items-center gap-3">
          <button
            className="btn btn-primary"
            onClick={async () => {
              setS(await adminBackend.saveSettings(s));
              setSaved(true);
            }}
          >
            Save
          </button>
          {saved && <span className="text-[14px] text-green">Saved.</span>}
        </div>
        <p className="text-[12.5px] text-muted">
          Demo: settings are saved on this phone only. After the Supabase step, the app and the AI draft server read them from the database.
        </p>
      </Panel>
    </div>
  );
}
