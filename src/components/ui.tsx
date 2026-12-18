"use client";
/* Small shared building blocks used by many screens. */
import { ChevronLeft, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { config, isDemo } from "@/lib/config";
import { steps } from "@/lib/i18n";
import type { Lang } from "@/lib/types";
import { useApp } from "./AppProvider";

export function Logo({ className = "h-12", dark = false }: { className?: string; dark?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element -- small local SVG, no resizing needed
  return <img src={dark ? "/brand/demngal-logo-on-dark.svg" : "/brand/demngal-logo-color.svg"} alt="ɗemngal" className={className} />;
}

export function Mark({ className = "h-10 w-10" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- small local SVG
  return <img src="/brand/demngal-mark-color.svg" alt="" aria-hidden="true" className={className} />;
}

export function Splash() {
  return (
    <div className="screen flex flex-col items-center justify-center bg-cream" aria-busy="true">
      <Mark className="h-20 w-20 animate-pulse" />
    </div>
  );
}

export function LangSwitch({ dark = false }: { dark?: boolean }) {
  const { lang, setLang, t } = useApp();
  const opts: Lang[] = ["en", "fr"];
  return (
    <div
      role="radiogroup"
      aria-label={t("langSwitch")}
      className={`inline-flex rounded-full p-1 text-sm font-semibold ${dark ? "bg-white/15" : "bg-white border border-line"}`}
    >
      {opts.map((l) => (
        <button
          key={l}
          role="radio"
          aria-checked={lang === l}
          onClick={() => setLang(l)}
          className={`min-h-9 min-w-11 rounded-full px-3 ${
            lang === l ? (dark ? "bg-white text-green" : "bg-green text-white") : dark ? "text-white" : "text-muted"
          }`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

/** Green top bar with optional back button, used by most screens. */
export function TopBar({
  title,
  back,
  right,
  sub,
}: {
  title: React.ReactNode;
  back?: string | true;
  right?: React.ReactNode;
  sub?: React.ReactNode;
}) {
  const router = useRouter();
  const { t } = useApp();
  return (
    <header className="safe-top sticky top-0 z-20 bg-green text-white">
      <div className="mx-auto flex min-h-14 max-w-2xl items-center gap-2 px-2">
        {back ? (
          <button
            aria-label={t("back")}
            onClick={() => (back === true ? router.back() : router.push(back))}
            className="flex h-11 w-11 items-center justify-center rounded-full"
          >
            <ChevronLeft size={26} />
          </button>
        ) : (
          <span className="w-2" />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[17px] font-semibold leading-tight">{title}</h1>
          {sub && <p className="truncate text-[12.5px] text-white/80">{sub}</p>}
        </div>
        {right}
      </div>
    </header>
  );
}

export function DemoBanner() {
  const { t } = useApp();
  if (!isDemo) return null;
  return (
    <p className="bg-flag-yellow/90 px-3 py-1.5 text-center text-[12.5px] font-medium text-ink">
      {t("demoNotice", { code: config.demoCode })}
    </p>
  );
}

/** Bottom sheet (modal). Closes with the X, the backdrop or Escape. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const { t } = useApp();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="sheet max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white px-4 pt-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 pb-2">
          <h2 className="flex-1 text-lg font-semibold">{title}</h2>
          <button aria-label={t("close")} onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full">
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function StepList({ text }: { text: string }) {
  return (
    <ol className="list-decimal space-y-1.5 pl-5 text-[15px]">
      {steps(text).map((s, i) => (
        <li key={i}>{s}</li>
      ))}
    </ol>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-white p-4 ${className}`}>{children}</section>;
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-[14px] font-medium text-flag-red">
      {children}
    </p>
  );
}

export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-green underline underline-offset-4">
      {children}
    </Link>
  );
}

export function Page({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <main className={`mx-auto w-full max-w-2xl px-4 py-5 ${className}`}>{children}</main>;
}
