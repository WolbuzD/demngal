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
import type { ExpertTask, MeaningCheck } from "@/lib/types";

const MEAN_ICON: Record<MeaningCheck, string> = { yes: "✅", partly: "🟡", no: "❌" };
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
  meaning?: MeaningCheck;
}

function Experts() {
  const { t, lang, profile, session } = useApp();
  const doneKey = "expert_done_" + (session?.userId ?? "");
  const [task, setTask] = useState<ExpertTask | null | undefined>(undefined);
  const [text, setText] = useState("");
  const [model, setModel] = useState("");
  // transcribe tasks: step 1 = write what was said (prompt hidden), step 2 = check the meaning (word/sentence only)
  const [step, setStep] = useState<1 | 2>(1);
  const [done, setDone] = useState<Done[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const next = await backend.nextExpertTask(ls.get<string[]>(doneKey, []));
    setTask(next);
    setText(next?.type === "transcribe" ? next.mainDraft.text : "");
    setModel(next?.type === "transcribe" ? next.mainDraft.model : "");
    setStep(1);
    setErr("");
  }, [doneKey]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first task on open
    void load();
  }, [load]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [task, done.length, step]);

  if (!profile?.roles.includes("expert")) {
    return (
      <ChatScreen title={t("ch_experts")} icon="⭐">
        <Page>
          <p className="text-muted">{t("noRole")}</p>
        </Page>
      </ChatScreen>
    );
  }

  const needsMeaning = task?.type === "transcribe" && (task.promptKind === "word" || task.promptKind === "sentence");

  /** Send button in step 1. */
  const onSend = () => {
    if (!task) return;
    if (!text.trim()) return setErr(t("emptyText"));
    if (needsMeaning && step === 1) {
      stopAll();
      return setStep(2);
    }
    void finish(false);
  };

  const finish = async (cantTell = false, meaning?: MeaningCheck) => {
    if (!task) return;
    if (!cantTell && !text.trim()) return setErr(t("emptyText"));
    setBusy(true);
    stopAll();
    await backend.submitExpertTask(task.id, { text: text.trim(), model, cantTell, meaningCheck: meaning });
    ls.set(doneKey, [...ls.get<string[]>(doneKey, []), task.id]);
    setDone((d) => [
      ...d,
      {
        id: task.id,
        label: task.type === "transcribe" ? t("transcribeJob") : task.size === "story" ? t("translateStory") : t("translateSentence"),
        text: cantTell ? "—" : text.trim(),
        time: clock(),
        meaning,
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
                {d.meaning && (
                  <p className="mt-1 text-[12.5px] text-muted">
                    {MEAN_ICON[d.meaning]} {t(d.meaning === "yes" ? "mYes" : d.meaning === "partly" ? "mPartly" : "mNo")}
                  </p>
                )}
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
              <p className="text-[12px] font-semibold uppercase tracking-wide text-green">
                {needsMeaning ? (step === 1 ? t("step1") : t("step2")) : t("transcribeJob")}
              </p>
              <div className="my-2">
                <VoiceNote
                  id={"task-" + task.id}
                  getAudio={() => backend.getTaskAudio(task.id)}
                  durationSec={task.durationSec}
                  bars={toBars(Array.from({ length: 40 }, (_, i) => Math.abs(Math.sin(i / 3 + rng(hash(task.id))() * 6))), 32)}
                  status="draft"
                />
              </div>
              {step === 1 ? (
                <>
                  {/* the prompt stays hidden here, so the text is what was said, not what should have been said */}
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
                </>
              ) : (
                <div>
                  <p className="text-[12.5px] text-muted">{t("meanSaid")}</p>
                  <p className="mt-0.5 whitespace-pre-wrap text-[16px] font-medium">{text.trim()}</p>
                  <div className="mt-2.5 rounded-xl bg-cream px-3 py-2">
                    <p className="text-[13px] text-muted">{t("meanAsk")}</p>
                    <p className="mt-0.5 text-[16px] font-semibold">“{task.promptText}”</p>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                    {(["yes", "partly", "no"] as MeaningCheck[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        disabled={busy}
                        onClick={() => void finish(false, k)}
                        className="btn btn-outline min-h-12 px-2 text-[15px]"
                      >
                        {MEAN_ICON[k]} {t(k === "yes" ? "mYes" : k === "partly" ? "mPartly" : "mNo")}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[12px] text-muted">{t("mNote")}</p>
                  <button type="button" onClick={() => setStep(1)} className="mt-1 min-h-10 text-[13.5px] font-semibold text-green">
                    ← {t("step1")}
                  </button>
                </div>
              )}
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

      {task && step === 1 && (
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
            <button className="btn btn-primary flex-[1.3]" onClick={onSend} disabled={busy}>
              <Send size={18} /> {t("send")}
            </button>
          </div>
        </div>
      )}
    </ChatScreen>
  );
}
