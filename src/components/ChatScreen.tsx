"use client";
import { useApp } from "./AppProvider";
import { OfflineBanner } from "./OfflineBanner";
import { DemoBanner, TopBar } from "./ui";

/** Full-height chat layout: header, banners, then the chat body fills the rest of the screen. */
export function ChatScreen({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  const { t } = useApp();
  return (
    <div className="flex h-[100vh] h-[100dvh] flex-col bg-white">
      <TopBar
        back="/chats"
        title={
          <span className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-cream text-lg">{icon}</span>
            {title}
          </span>
        }
        sub={<span className="pl-11">{t("online")}</span>}
      />
      <DemoBanner />
      <OfflineBanner />
      {children}
    </div>
  );
}
