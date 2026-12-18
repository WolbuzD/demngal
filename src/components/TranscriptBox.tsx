"use client";
/*
 * Transcript box (Experts chat now, admin Review later).
 * One editable box, filled with the main model's draft. Words the model is
 * unsure about get a wavy underline. "Try other model" swaps in the second
 * model's draft, with Undo. Pular letter keys under the box. Spell-check off.
 */
import { Shuffle, Undo2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useApp } from "./AppProvider";

const KEYS = ["ɓ", "ɗ", "ŋ", "ɲ", "ƴ", "Ɓ", "Ɗ", "Ŋ", "Ɲ", "Ƴ"];

export interface Draft {
  text: string;
  unsure?: number[]; // word positions the model is unsure about
  model: string;
}

export function TranscriptBox({
  value,
  onChange,
  main,
  second,
  onModel,
  placeholder,
  label,
  footer,
}: {
  value: string;
  onChange: (v: string) => void;
  main?: Draft;
  second?: Draft;
  onModel?: (model: string) => void;
  placeholder?: string;
  /** Badge above the box; default "AI draft, not verified". */
  label?: React.ReactNode;
  /** Replaces the "unsure words · Draft from" line under the box. */
  footer?: React.ReactNode;
}) {
  const { t } = useApp();
  const ta = useRef<HTMLTextAreaElement>(null);
  const [current, setCurrent] = useState<Draft | undefined>(main);
  const [undo, setUndo] = useState<{ text: string; draft?: Draft } | null>(null);

  // grow with the text so the underline layer always lines up
  useLayoutEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }, [value]);

  const insert = (ch: string) => {
    const el = ta.current;
    if (!el) return onChange(value + ch);
    const a = el.selectionStart ?? value.length;
    const b = el.selectionEnd ?? value.length;
    const next = value.slice(0, a) + ch + value.slice(b);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + ch.length, a + ch.length);
    });
  };

  // underline layer: same text, unsure words wrapped in <mark>
  const base = (current?.text ?? "").split(/\s+/).filter(Boolean);
  const unsure = new Set(current?.unsure ?? []);
  let wi = -1;
  const layer = value.split(/(\s+)/).map((part, i) => {
    if (!part || /^\s+$/.test(part)) return <span key={i}>{part}</span>;
    wi++;
    return unsure.has(wi) && base[wi] === part ? <mark key={i}>{part}</mark> : <span key={i}>{part}</span>;
  });

  return (
    <div>
      {main && (
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
          {label ?? <span className="rounded-full bg-flag-yellow/40 px-2 py-0.5 font-semibold">{t("aiDraft")}</span>}
          {second && !undo && (
            <button
              type="button"
              className="btn btn-ghost min-h-9 px-2 text-[13px]"
              onClick={() => {
                setUndo({ text: value, draft: current });
                setCurrent(second);
                onChange(second.text);
                onModel?.(second.model);
              }}
            >
              <Shuffle size={15} /> {t("tryOther")}
            </button>
          )}
          {undo && (
            <button
              type="button"
              className="btn btn-ghost min-h-9 px-2 text-[13px]"
              onClick={() => {
                setCurrent(undo.draft);
                onChange(undo.text);
                onModel?.(undo.draft?.model ?? "");
                setUndo(null);
              }}
            >
              <Undo2 size={15} /> {t("undo")}
            </button>
          )}
        </div>
      )}
      <div className="tb-wrap rounded-2xl border-2 border-line bg-white focus-within:border-green">
        <div className="tb-back" aria-hidden="true">
          {layer}
          {"\n"}
        </div>
        <textarea
          ref={ta}
          className="tb-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          autoComplete="off"
          lang="ff"
          rows={3}
          placeholder={placeholder}
        />
      </div>
      {main && footer !== undefined && <p className="mt-1 text-[12px] text-muted">{footer}</p>}
      {main && footer === undefined && (
        <p className="mt-1 text-[12px] text-muted">
          {current?.unsure?.length ? t("unsureHint") + " · " : ""}
          {t("modelUsed", { m: current?.model ?? "" })}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label={t("pularKeys")}>
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insert(k)}
            className="h-11 min-w-11 rounded-xl border border-line bg-white text-xl font-semibold active:bg-cream"
          >
            {k}
          </button>
        ))}
      </div>
    </div>
  );
}
