"use client";
/* Screen 8: Main chat */
import { useApp } from "@/components/AppProvider";
import { ChatScreen } from "@/components/ChatScreen";
import { Gate } from "@/components/Gate";
import { RecordingChat } from "@/components/RecordingChat";
import { Mark } from "@/components/ui";

export default function MainChatPage() {
  return (
    <Gate need="app">
      <Main />
    </Gate>
  );
}

function Main() {
  const { t } = useApp();
  return (
    <ChatScreen title={t("ch_main")} icon={<Mark className="h-7 w-7" />}>
      <RecordingChat chat="main" />
    </ChatScreen>
  );
}
