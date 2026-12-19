"use client";
/*
 * Screens 8 (main chat), 9 (recorder), 10 (sending) and 15b (Studio lines).
 * The app sends a prompt; the person answers with a voice note.
 */
import { Flag, SkipForward } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { takeQuality, toBars } from "@/lib/audio/format";
import { stopAll } from "@/lib/audio/player";
import type { RecNotice, Take } from "@/lib/audio/useRecorder";
import { MAX_SECONDS, config } from "@/lib/config";
import { enqueue, getOutAudio, retry, useOutbox } from "@/lib/outbox";
import { backend, type PromptFilter } from "@/lib/services";
import type { ChatId, Prompt, Recording, ReportReason } from "@/lib/types";
import { useRecordings } from "@/lib/useRecordings";
import { clock, uid } from "@/lib/util";
import { useApp } from "./AppProvider";
import { ListenButton } from "./ListenButton";
import { RecorderBar } from "./RecorderBar";
import { ReportSheet } from "./ReportSheet";
import { Scene } from "./Scene";
import { VoiceNote } from "./VoiceNote";

type Msg =
  | { id: string; k: "bot"; text: string; time: string }
  | { id: string; k: "prompt"; prompt: Prompt; state: "open" | "answered" | "skipped" | "reported"; time: string }
  | { id: string; k: "note"; recId: string; durationSec: number; bars: number[]; time: string; blob: Blob };

interface Draft {
  take: Take;
  bars: number[];
  quality: "ok" | "quiet" | "loud";
}

const FILTERS: PromptFilter[] = ["mix", "word", "sentence", "picture", "story", "read"];

/**
 * Prompts shown this visit that the next lookup must skip. Answered ones are left out: they are saved as
 * done on the server before the next lookup, and leaving them out lets a Studio line sent back by the admin return.
 */
const notAnsweredIds = (msgs: Msg[]) =>
  msgs.filter((m): m is Extract<Msg, { k: "prompt" }> => m.k === "prompt" && m.state !== "answered").map((m) => m.prompt.id);

export function RecordingChat({ chat }: { chat: Exclude<ChatId, "experts"> }) {
  const { t, lang, profile } = useApp();
  const outbox = useOutbox();
  const { all } = useRecordings();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [filter, setFilter] = useState<PromptFilter>("mix");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [typing, setTyping] = useState(false);
  const [report, setReport] = useState(false);
  const [showText, setShowText] = useState<Record<string, boolean>>({});
  const listRef = useRef<HTMLDivElement>(null);
  const msgsRef = useRef<Msg[]>([]);
  useEffect(() => {
    msgsRef.current = msgs;
  }, [msgs]);
  const sentThisVisit = useRef(0);
  const studio = chat === "studio";
  const nonReader = profile?.reads === "none";

  const open = [...msgs].reverse().find((m): m is Extract<Msg, { k: "prompt" }> => m.k === "prompt" && m.state === "open");

  const push = useCallback((m: Msg | Msg[]) => setMsgs((ms) => [...ms, ...(Array.isArray(m) ? m : [m])]), []);
  const bot = useCallback((text: string) => push({ id: uid(), k: "bot", text, time: clock() }), [push]);
  /** Show a prompt. A Studio line sent back by the admin carries its note inside the card (p.again). */
  const pushPrompt = useCallback((p: Prompt) => push({ id: uid(), k: "prompt", prompt: p, state: "open", time: clock() }), [push]);

  // one lookup at a time, so a returned line can't arrive twice or after "all done"
  const loading = useRef(false);
  const loadNext = useCallback(
    async (f: PromptFilter, delay = 500) => {
      if (!profile) return;
      loading.current = true;
      setTyping(true);
      const [p] = await Promise.all([backend.nextPrompt(chat, f, profile, notAnsweredIds(msgsRef.current)), new Promise((r) => setTimeout(r, delay))]);
      setTyping(false);
      loading.current = false;
      if (p) pushPrompt(p);
      else {
        // "all done" once: not again while it is still the last message (nothing new arrived since)
        const done = t(chat === "studio" ? "noMoreStudio" : "noMore");
        const last = msgsRef.current[msgsRef.current.length - 1];
        if (!(last?.k === "bot" && last.text === done)) bot(done);
      }
    },
    [chat, profile, pushPrompt, bot, t],
  );

  // greeting + first prompt
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !profile) return;
    started.current = true;
    const nick = profile.nickname;
    const langName = lang === "fr" ? t("langNameFr") : t("langNameEn");
    bot(studio ? t("hello_studio", { nick }) : nonReader ? t("hello_none", { nick }) : t("hello_main", { nick, lang: langName }));
    void loadNext("mix", 700);
  }, [profile, bot, loadNext, lang, t, studio, nonReader]);

  // New lines can arrive while this chat sits on "nothing left" (e.g. the admin just sent a line to Studio).
  // Check again quietly when the chat is opened again and when the person comes back to the app.
  const openRef = useRef(false);
  const filterRef = useRef(filter);
  const shownBefore = useRef(false);
  useEffect(() => {
    openRef.current = !!open || typing || !!draft;
    filterRef.current = filter;
  }, [open, typing, draft, filter]);
  useEffect(() => {
    if (!profile) return;
    const check = async () => {
      if (!started.current || openRef.current || loading.current || document.visibilityState !== "visible") return;
      loading.current = true;
      const p = await backend.nextPrompt(chat, filterRef.current, profile, notAnsweredIds(msgsRef.current)).catch(() => null);
      loading.current = false;
      if (p && !openRef.current) pushPrompt(p);
    };
    // the first load is done by the greeting above; later runs = the chat is shown again
    if (shownBefore.current) void check();
    shownBefore.current = true;
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [chat, profile, pushPrompt]);

  // keep the newest message in view
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [msgs.length, typing, draft]);

  const closePrompt = (state: "answered" | "skipped" | "reported") =>
    setMsgs((ms) => ms.map((m) => (m.k === "prompt" && m.state === "open" ? { ...m, state } : m)));

  const onTake = (take: Take) => {
    const quality = takeQuality(take.levels, studio);
    setDraft({ take, bars: toBars(take.levels, 32), quality });
  };
  const onNotice = (n: RecNotice) => bot(t(n));

  const send = async () => {
    if (!draft || !open || !profile) return;
    stopAll();
    const p = open.prompt;
    const rec: Recording = {
      id: uid(),
      promptId: p.id,
      promptKind: p.kind,
      promptText: p.pular || (lang === "fr" ? p.fr : p.en),
      chat,
      durationSec: +draft.take.durationSec.toFixed(2),
      mime: draft.take.mime,
      createdAt: new Date().toISOString(),
      upload: "queued",
      review: "pending",
      quality: draft.quality,
    };
    push({ id: uid(), k: "note", recId: rec.id, durationSec: rec.durationSec, bars: draft.bars, time: clock(), blob: draft.take.blob });
    setDraft(null);
    closePrompt("answered");
    await enqueue(rec, draft.take.blob);
    await backend.markPromptDone(chat, p.id, "answered");
    sentThisVisit.current += 1;
    const total = all.length + 1;
    if (total % 10 === 0) bot(t("celebrate", { n: total }));
    else if (todayAfterSend() === config.dailyGoal) bot(t("goalBot", { n: config.dailyGoal }));
    void loadNext(filter);
  };

  const todayAfterSend = () => {
    const d = new Date().toDateString();
    return all.filter((r) => new Date(r.createdAt).toDateString() === d).length + 1;
  };

  const skip = async () => {
    if (!open) return;
    stopAll();
    setDraft(null);
    closePrompt("skipped");
    await backend.markPromptDone(chat, open.prompt.id, "skipped");
    bot(t("skippedBot"));
    void loadNext(filter, 300);
  };

  const doReport = async (r: ReportReason) => {
    setReport(false);
    if (!open) return;
    stopAll();
    setDraft(null);
    closePrompt("reported");
    await backend.markPromptDone(chat, open.prompt.id, "reported", r);
    bot(t("reportedBot"));
    void loadNext(filter, 300);
  };

  const changeFilter = (f: PromptFilter) => {
    if (f === filter) return;
    stopAll();
    setFilter(f);
    setDraft(null);
    // replace the open prompt with one of the new type
    const left = msgsRef.current.filter((m) => !(m.k === "prompt" && m.state === "open"));
    // Read works differently (read Pular text aloud): explain it the first time it is opened this visit
    const readHello = t("hello_read", { nick: profile?.nickname ?? "" });
    if (f === "read" && !left.some((m) => m.k === "bot" && m.text === readHello)) left.push({ id: uid(), k: "bot", text: readHello, time: clock() });
    msgsRef.current = left;
    setMsgs(left);
    void loadNext(f, 200);
  };

  const filters = FILTERS.filter((f) => (f === "read" ? profile?.reads === "pular" : true)).filter(
    (f) => !(nonReader && (f === "story" || f === "read")),
  );
  const kindLabel = (p: Prompt) => t(`k_${p.kind}`);
  const ask = (p: Prompt) => t(`ask_${p.kind}`);
  const maxSec = open ? MAX_SECONDS[open.prompt.kind] ?? 60 : 60;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {!studio && (
        <nav className="flex gap-2 overflow-x-auto border-b border-line bg-white px-3 py-2 [scrollbar-width:none]">
          {filters.map((f) => (
            <button
              key={f}
              aria-pressed={filter === f}
              onClick={() => changeFilter(f)}
              className={`min-h-9 shrink-0 rounded-full px-3.5 text-[14px] font-semibold ${filter === f ? "bg-green text-white" : "bg-cream text-ink"}`}
            >
              {t(`f_${f}`)}
            </button>
          ))}
        </nav>
      )}

      <div ref={listRef} className="chat-bg min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <div className="mx-auto flex max-w-2xl flex-col gap-2.5">
          {msgs.map((m) => {
            if (m.k === "bot")
              return (
                <div key={m.id} className="bubble-in pop max-w-[88%] rounded-2xl px-3 py-2 text-[15.5px] shadow-sm">
                  {m.text}
                  <span className="ml-2 align-bottom text-[11px] text-muted">{m.time}</span>
                </div>
              );
            if (m.k === "note") {
              const o = outbox.find((x) => x.id === m.recId);
              const server = all.find((x) => x.id === m.recId && !outbox.some((y) => y.id === x.id));
              const status = o ? o.upload : server?.review === "approved" ? "approved" : "sent";
              return (
                <VoiceNote
                  key={m.id}
                  id={"note-" + m.recId}
                  getAudio={async () => m.blob ?? (await getOutAudio(m.recId)) ?? (await backend.getRecordingAudio(m.recId))}
                  durationSec={m.durationSec}
                  bars={m.bars}
                  status={status}
                  progress={o?.progress}
                  time={m.time}
                  onRetry={() => void retry(m.recId)}
                />
              );
            }
            const p = m.prompt;
            const isOpen = m.state === "open";
            const text = p.pular || (lang === "fr" ? p.fr : p.en);
            const hideText = nonReader && !p.pular && !showText[m.id];
            return (
              <div key={m.id} className={`bubble-in pop max-w-[92%] rounded-2xl p-3 shadow-sm ${isOpen ? "" : "opacity-70"}`}>
                {p.again && (
                  <p className="mb-2 rounded-lg border-l-4 border-amber bg-amber/10 px-2 py-1.5 text-[13px] leading-snug" data-again={p.again}>
                    {t(p.again === "noise" ? "again_noise" : p.again === "misread" ? "again_misread" : "again_other")}
                  </p>
                )}
                <p className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-green">
                  {kindLabel(p)} · {ask(p)}
                </p>
                {p.kind === "picture" && <Scene id={p.scene} label={text} />}
                {hideText ? (
                  <button className="mt-1 text-[13px] text-muted underline" onClick={() => setShowText((s) => ({ ...s, [m.id]: true }))}>
                    {t("showText")}
                  </button>
                ) : (
                  <p className={`${p.kind === "word" ? "text-2xl font-semibold" : p.kind === "story" ? "text-[16px] leading-relaxed" : "text-[18px] font-medium"} ${p.kind === "picture" ? "mt-2" : ""}`}>
                    {text}
                  </p>
                )}
                {isOpen && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {!p.pular && <ListenButton id={"prompt-" + p.id + "-" + lang} text={lang === "fr" ? p.fr : p.en} lang={lang} url={p.audio?.[lang]} big={nonReader} />}
                    <button onClick={skip} className="btn btn-ghost min-h-10 px-3 text-[14px]">
                      <SkipForward size={17} /> {t("skip")}
                    </button>
                    <button onClick={() => setReport(true)} className="btn btn-ghost min-h-10 px-3 text-[14px] text-muted">
                      <Flag size={16} /> {t("report")}
                    </button>
                  </div>
                )}
                <span className="mt-1 block text-right text-[11px] text-muted">{m.time}</span>
              </div>
            );
          })}

          {draft && (
            <div className="flex flex-col items-end gap-1">
              <VoiceNote id="draft" getAudio={async () => draft.take.blob} durationSec={draft.take.durationSec} bars={draft.bars} status="draft" />
              <p className={`text-[13px] font-medium ${draft.quality === "ok" ? "text-green" : "text-amber"}`}>
                {draft.quality === "quiet" ? t("qQuiet") : draft.quality === "loud" ? t("qLoud") : t("qOk")}
              </p>
              {studio && draft.quality !== "ok" && <p className="max-w-[88%] text-right text-[13px] text-amber">{t("studioStrict")}</p>}
              <p className="text-[12.5px] text-muted">{t("reviewHint")}</p>
            </div>
          )}

          {typing && (
            <div className="bubble-in w-16 rounded-2xl px-3 py-3 shadow-sm" aria-label="…">
              <span className="flex gap-1">
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted [animation-delay:-0.2s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted [animation-delay:-0.1s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted" />
              </span>
            </div>
          )}
        </div>
      </div>

      <RecorderBar
        maxSeconds={maxSec}
        disabled={!open || typing}
        hasDraft={!!draft}
        onTake={onTake}
        onNotice={onNotice}
        onRedo={() => {
          stopAll();
          setDraft(null);
        }}
        onSend={() => void send()}
      />

      {report && open && <ReportSheet isPicture={open.prompt.kind === "picture"} onPick={doReport} onClose={() => setReport(false)} />}
    </div>
  );
}
