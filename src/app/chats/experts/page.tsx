"use client";
/*
 * Screen 15a: Experts chat.
 * Main job: listen to a recording and fix the AI draft in the transcript box.
 * When nothing is left to transcribe: write the Pular for a sentence or short story.
 * The admin checks all of this work.
 */
import { Send, SkipForward } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { ChatScreen } from "@/components/ChatScreen";
import { Gate } from "@/components/Gate";
import { ListenButton } from "@/components/ListenButton";
import { TranscriptBox } from "@/components/TranscriptBox";
import { VoiceNote } from "@/components/VoiceNote";
import { ErrorText, Page } from "@/components/ui";
import { toBars } from "@/lib/audio/format";
import { stopAll } from "@/lib/audio/player";
import { backend } from "@/lib/services";
import type { ExpertTask } from "@/lib/types";
import { clock, hash, ls, rng } from "@/lib/util";

export default function ExpertsPage() {
  return (
    <Gate need="app">
      <Experts />
    </Gate>
  );
}

interface Done {
  id: string;
  label: string;
  text: string;
  time: string;
}

function Experts() {
  const { t, lang, profile, session } = useApp();
  const doneKey = "expert_done_" + (session?.userId ?? "");
  const [task, setTask] = useState<ExpertTask | null | undefined>(undefined);
  const [text, setText] = useState("");
  const [model, setModel] = useState("");
  const [done, setDone] = useState<Done[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const next = await backend.nextExpertTask(ls.get<string[]>(doneKey, []));
    setTask(next);
    setText(next?.type === "transcribe" ? next.mainDraft.text : "");
    setModel(next?.type === "transcribe" ? next.mainDraft.model : "");
    setErr("");
  }, [doneKey]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first task on open
    void load();
  }, [load]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [task, done.length]);

  if (!profile?.roles.includes("expert")) {
    return (
      <ChatScreen title={t("ch_experts")} icon="⭐">
        <Page>
          <p className="text-muted">{t("noRole")}</p>
        </Page>
      </ChatScreen>
    );
  }

  const finish = async (cantTell = false) => {
    if (!task) return;
    if (!cantTell && !text.trim()) return setErr(t("emptyText"));
    setBusy(true);
    stopAll();
    await backend.submitExpertTask(task.id, { text: text.trim(), model, cantTell });
    ls.set(doneKey, [...ls.get<string[]>(doneKey, []), task.id]);
    setDone((d) => [
      ...d,
      {
        id: task.id,
        label: task.type === "transcribe" ? t("transcribeJob") : task.size === "story" ? t("translateStory") : t("translateSentence"),
        text: cantTell ? "—" : text.trim(),
        time: clock(),
      },
    ]);
    setBusy(false);
    await load();
  };

  const skip = async () => {
    if (!task) return;
    stopAll();
    ls.set(doneKey, [...ls.get<string[]>(doneKey, []), task.id]);
    await load();
  };

  return (
    <ChatScreen title={t("ch_experts")} icon="⭐">
      <div ref={listRef} className="chat-bg min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <div className="mx-auto flex max-w-2xl flex-col gap-3">
          <div className="bubble-in max-w-[92%] rounded-2xl px-3 py-2 text-[15.5px] shadow-sm">{t("hello_experts", { nick: profile.nickname })}</div>

          {done.map((d) => (
            <div key={d.id} className="flex flex-col gap-1">
              <div className="bubble-out ml-auto max-w-[88%] rounded-2xl px-3 py-2 shadow-sm">
                <p className="text-[12px] font-semibold text-green">{d.label}</p>
                <p className="whitespace-pre-wrap text-[15.5px]">{d.text}</p>
                <span className="block text-right text-[11px] text-muted">{d.time} ✓✓</span>
              </div>
              <div className="bubble-in max-w-[88%] rounded-2xl px-3 py-2 text-[15px] shadow-sm">
                {d.label === t("transcribeJob") ? t("thanksTranscribe") : t("thanksTranslate")}
              </div>
            </div>
          ))}

          {task === null && <div className="bubble-in max-w-[88%] rounded-2xl px-3 py-2 shadow-sm">{t("expertsDone")}</div>}

          {task?.type === "transcribe" && (
            <div className="bubble-in rounded-2xl p-3 shadow-sm">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-green">{t("transcribeJob")}</p>
              <p className="mb-2 text-[13.5px] text-muted">{t("promptWas", { p: task.promptText })}</p>
              <div className="mb-3">
                <VoiceNote
                  id={"task-" + task.id}
                  getAudio={() => backend.getTaskAudio(task.id)}
                  durationSec={task.durationSec}
                  bars={toBars(Array.from({ length: 40 }, (_, i) => Math.abs(Math.sin(i / 3 + rng(hash(task.id))() * 6))), 32)}
                  status="draft"
                />
              </div>
              <p className="mb-2 text-[15px] font-medium">{t("transcribeAsk")}</p>
              <TranscriptBox
                key={task.id}
                value={text}
                onChange={(v) => {
                  setText(v);
                  setErr("");
                }}
                main={task.mainDraft}
                second={task.secondDraft}
                onModel={setModel}
              />
            </div>
          )}

          {task?.type === "translate" && (
            <div className="bubble-in rounded-2xl p-3 shadow-sm">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-green">
                {task.size === "story" ? t("translateStory") : t("translateSentence")}
              </p>
              <p className={`my-2 ${task.size === "story" ? "text-[16px] leading-relaxed" : "text-[18px] font-medium"}`}>
                {lang === "fr" ? task.fr : task.en}
              </p>
              <ListenButton id={"x-" + task.id + lang} text={lang === "fr" ? task.fr : task.en} lang={lang} />
              <p className="mb-2 mt-3 text-[15px] font-medium">{t("translateAsk")}</p>
              <TranscriptBox key={task.id} value={text} onChange={setText} placeholder={t("writePh")} />
            </div>
          )}
          <ErrorText>{err}</ErrorText>
        </div>
      </div>

      {task && (
        <div className="safe-bottom border-t border-line bg-white">
          <div className="mx-auto flex max-w-2xl gap-2 px-3 pt-2">
            <button className="btn btn-ghost px-3" onClick={skip} disabled={busy}>
              <SkipForward size={18} /> {t("skip")}
            </button>
            {task.type === "transcribe" && (
              <button className="btn btn-outline flex-1 whitespace-nowrap px-3" onClick={() => finish(true)} disabled={busy}>
                {t("cantTell")}
              </button>
            )}
            <button className="btn btn-primary flex-[1.3]" onClick={() => finish(false)} disabled={busy}>
              <Send size={18} /> {t("send")}
            </button>
          </div>
        </div>
      )}
    </ChatScreen>
  );
}
