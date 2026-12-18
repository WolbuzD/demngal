"use client";
/* Screen 7: Chat list (main chat for everyone; Experts / Studio only with that role) */
import Link from "next/link";
import { CircleHelp, UserRound } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Gate } from "@/components/Gate";
import { DemoBanner, LangSwitch, Mark } from "@/components/ui";
import { config } from "@/lib/config";
import { useRecordings } from "@/lib/useRecordings";

export default function ChatsPage() {
  return (
    <Gate need="app">
      <Chats />
    </Gate>
  );
}

function Chats() {
  const { t, profile } = useApp();
  const { todayCount, outbox } = useRecordings();
  const roles = profile?.roles ?? [];
  const goal = config.dailyGoal;
  const pct = Math.min(1, todayCount / goal);
  const waiting = outbox.length;

  return (
    <div className="screen bg-white">
      <header className="safe-top sticky top-0 z-20 bg-green text-white">
        <div className="mx-auto flex min-h-14 max-w-2xl items-center gap-2 px-3">
          <h1 className="flex-1 text-xl font-semibold">{t("chatsTitle")}</h1>
          <LangSwitch dark />
          <Link href="/help" aria-label={t("help")} className="flex h-11 w-11 items-center justify-center rounded-full">
            <CircleHelp />
          </Link>
          <Link href="/profile" aria-label={t("profile")} className="flex h-11 w-11 items-center justify-center rounded-full">
            <UserRound />
          </Link>
        </div>
      </header>
      <DemoBanner />

      <main className="mx-auto max-w-2xl">
        {/* daily goal badge */}
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <div
            className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-bold"
            style={{ background: `conic-gradient(var(--green) ${pct * 360}deg, var(--line) 0)` }}
            aria-hidden="true"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white">{todayCount >= goal ? "🔥" : todayCount}</span>
          </div>
          <div>
            <p className="font-semibold">{todayCount >= goal ? t("goalReached") : t("dailyGoal", { n: todayCount, goal })}</p>
            {waiting > 0 && <p className="text-sm text-amber">{t("pendingUploads", { n: waiting })}</p>}
          </div>
        </div>

        <ul>
          <ChatRow href="/chats/main" icon={<Mark className="h-9 w-9" />} title={t("ch_main")} sub={t("ch_main_sub")} />
          {roles.includes("expert") && (
            <ChatRow href="/chats/experts" icon={<span className="text-2xl">⭐</span>} title={t("ch_experts")} sub={t("ch_experts_sub")} />
          )}
          {roles.includes("studio") && (
            <ChatRow href="/chats/studio" icon={<span className="text-2xl">🎙</span>} title={t("ch_studio")} sub={t("ch_studio_sub")} />
          )}
        </ul>
        {roles.length < 2 && <p className="px-4 py-6 text-center text-sm text-muted">{t("rolesNote")}</p>}
      </main>
    </div>
  );
}

function ChatRow({ href, icon, title, sub }: { href: string; icon: React.ReactNode; title: string; sub: string }) {
  return (
    <li>
      <Link href={href} className="flex min-h-[72px] items-center gap-3 border-b border-line px-4 py-3 active:bg-cream">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-cream">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16.5px] font-semibold">{title}</span>
          <span className="block truncate text-[14px] text-muted">{sub}</span>
        </span>
      </Link>
    </li>
  );
}
