"use client";
/* Screen 12: My profile */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronRight, LogOut, Trash2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Gate } from "@/components/Gate";
import { VoiceNote } from "@/components/VoiceNote";
import { Card, DemoBanner, LangSwitch, Page, TopBar } from "@/components/ui";
import { stopAll } from "@/lib/audio/player";
import { isDemo } from "@/lib/config";
import { countryName } from "@/lib/countries";
import { clearAudio } from "@/lib/idb";
import { clearOutbox, getOutAudio, removeFromOutbox, retry } from "@/lib/outbox";
import { backend } from "@/lib/services";
import type { Recording, Role } from "@/lib/types";
import { useRecordings } from "@/lib/useRecordings";
import { ls } from "@/lib/util";

export default function ProfilePage() {
  return (
    <Gate need="app">
      <ProfileScreen />
    </Gate>
  );
}

function ProfileScreen() {
  const { t, lang, profile, setProfile, refresh } = useApp();
  const router = useRouter();
  const { all, outbox, reload } = useRecordings();
  const [sure, setSure] = useState<string | null>(null);
  const [weak, setWeak] = useState(() => ls.get("weakNet", false));
  const [resetSure, setResetSure] = useState(false);
  if (!profile) return null;

  const approved = all.filter((r) => r.review === "approved").length;
  const minutes = all.reduce((s, r) => s + r.durationSec, 0) / 60;

  const del = async (r: Recording) => {
    if (sure !== r.id) return setSure(r.id);
    stopAll();
    if (outbox.some((o) => o.id === r.id)) await removeFromOutbox(r.id);
    else await backend.deleteRecording(r.id);
    setSure(null);
    await reload();
  };

  const toggleRole = async (role: Role) => {
    const roles = profile.roles.includes(role) ? profile.roles.filter((x) => x !== role) : [...profile.roles, role];
    setProfile(await backend.saveProfile({ roles }));
  };

  const status = (r: Recording) => {
    const o = outbox.find((x) => x.id === r.id);
    if (o) return o.upload === "failed" ? "failed" : o.upload;
    return r.review === "approved" ? "approved" : "sent";
  };
  const statusText = (r: Recording) => {
    if (outbox.some((x) => x.id === r.id)) return t("st_unsent");
    return t(`st_${r.review}`);
  };

  return (
    <div className="screen bg-cream">
      <TopBar title={t("profileTitle")} back="/chats" />
      <DemoBanner />
      <Page className="space-y-4">
        <Card>
          <p className="text-2xl font-semibold">{profile.nickname}</p>
          <p className="text-[14px] text-muted">
            {countryName(profile.countryLive, lang)} · {profile.ageRange.replace("-", "–")} · {t(`g_${profile.gender}`)}
          </p>
          <p className="mt-1 text-[12.5px] text-muted">
            {t("speakerIdL")}: <code>{profile.speakerId}</code>
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[
              [all.length, t("statSent")],
              [approved, t("statApproved")],
              [minutes.toFixed(1), t("statMinutes")],
            ].map(([n, l]) => (
              <div key={String(l)} className="rounded-xl bg-cream py-2">
                <p className="text-xl font-bold text-green">{n}</p>
                <p className="text-[12.5px] text-muted">{l}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="mb-2 font-semibold">{t("myRecordings")}</h2>
          {all.length === 0 && <p className="text-muted">{t("noRecordings")}</p>}
          <ul className="space-y-3">
            {all.map((r) => (
              <li key={r.id} className="border-b border-line pb-3 last:border-0">
                <p className="mb-1 line-clamp-2 text-[14.5px] font-medium">{r.promptText}</p>
                <VoiceNote
                  id={"mine-" + r.id}
                  getAudio={async () => (await getOutAudio(r.id)) ?? (await backend.getRecordingAudio(r.id))}
                  durationSec={r.durationSec}
                  bars={Array.from({ length: 28 }, (_, i) => 0.3 + 0.5 * Math.abs(Math.sin(i * 1.3 + r.durationSec)))}
                  status={status(r)}
                  progress={outbox.find((x) => x.id === r.id)?.progress}
                  time={new Date(r.createdAt).toLocaleDateString(lang)}
                  onRetry={() => void retry(r.id)}
                />
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-[12.5px] text-muted">{statusText(r)}</span>
                  <button onClick={() => del(r)} className={`btn min-h-9 px-3 text-[13px] ${sure === r.id ? "btn-danger" : "btn-ghost text-flag-red"}`}>
                    <Trash2 size={15} /> {sure === r.id ? t("deleteOneSure") : t("deleteOne")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12.5px] text-muted">{t("ticksHelp")}</p>
        </Card>

        <Card className="space-y-1">
          <div className="flex min-h-12 items-center justify-between">
            <span className="font-medium">{t("appLanguage")}</span>
            <LangSwitch />
          </div>
          <RowLink href="/about-you">{t("editAnswers")}</RowLink>
          <RowLink href="/install">{t("addToHome")}</RowLink>
          <RowLink href="/help">{t("help")}</RowLink>
          <button
            className="flex min-h-12 w-full items-center gap-2 font-medium"
            onClick={async () => {
              stopAll();
              await backend.signOut();
              await refresh();
              router.replace("/");
            }}
          >
            <LogOut size={18} /> {t("logout")}
          </button>
          <RowLink href="/profile/delete" danger>
            {t("deleteAccount")}
          </RowLink>
        </Card>

        {isDemo && (
          <Card className="space-y-3 border-dashed">
            <h2 className="font-semibold">{t("demoRolesT")}</h2>
            <p className="text-[13px] text-muted">{t("demoRolesNote")}</p>
            <div className="flex gap-2">
              {(["expert", "studio"] as Role[]).map((r) => (
                <button key={r} aria-pressed={profile.roles.includes(r)} onClick={() => toggleRole(r)} className="opt flex-1 text-center">
                  {r === "expert" ? "⭐ " + t("roleExpert") : "🎙 " + t("roleStudio")}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                className="h-6 w-6 accent-[var(--green)]"
                checked={weak}
                onChange={(e) => {
                  setWeak(e.target.checked);
                  ls.set("weakNet", e.target.checked);
                }}
              />
              <span>
                <span className="block font-medium">{t("demoWeakNet")}</span>
                <span className="block text-[12.5px] text-muted">{t("demoWeakNetSub")}</span>
              </span>
            </label>
            <button
              className={`btn w-full ${resetSure ? "btn-danger" : "btn-outline"}`}
              onClick={async () => {
                if (!resetSure) return setResetSure(true);
                stopAll();
                clearOutbox();
                ls.clearAll();
                await clearAudio();
                await refresh();
                router.replace("/");
              }}
            >
              {resetSure ? t("demoResetSure") : t("demoReset")}
            </button>
          </Card>
        )}
      </Page>
    </div>
  );
}

function RowLink({ href, children, danger = false }: { href: string; children: React.ReactNode; danger?: boolean }) {
  return (
    <Link href={href} className={`flex min-h-12 items-center justify-between font-medium ${danger ? "text-flag-red" : ""}`}>
      {children}
      <ChevronRight size={18} className="text-muted" />
    </Link>
  );
}
