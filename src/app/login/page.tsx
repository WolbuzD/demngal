"use client";
/* Screens 2 + 3: Log in (choose WhatsApp or email) and Enter code */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Mail, MessageCircle } from "lucide-react";
import { nextStep, useApp } from "@/components/AppProvider";
import { Gate } from "@/components/Gate";
import { RobotCheck } from "@/components/RobotCheck";
import { DemoBanner, ErrorText, LangSwitch, Page, TopBar } from "@/components/ui";
import { config } from "@/lib/config";
import { backend } from "@/lib/services";
import type { LoginMethod } from "@/lib/types";
import { EMAIL_RE, PHONE_RE } from "@/lib/util";

export default function LoginPage() {
  return (
    <Gate need="guest">
      <Login />
    </Gate>
  );
}

function Login() {
  const { t, refresh } = useApp();
  const router = useRouter();
  const methods = config.loginMethods.length ? config.loginMethods : (["email"] as LoginMethod[]);
  const [step, setStep] = useState<"contact" | "code">("contact");
  const [method, setMethod] = useState<LoginMethod>(methods[0]);
  const [phone, setPhone] = useState("+224 ");
  const [email, setEmail] = useState("");
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  const contact = method === "whatsapp" ? phone.replace(/[\s.-]/g, "") : email.trim();
  const other: LoginMethod | null = methods.find((m) => m !== method) ?? null;
  const methodName = (m: LoginMethod) => (m === "whatsapp" ? t("viaWhatsapp") : t("viaEmail"));

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  const send = async (resend = false) => {
    setErr("");
    setInfo("");
    if (method === "whatsapp" && !PHONE_RE.test(contact)) return setErr(t("badPhone"));
    if (method === "email" && !EMAIL_RE.test(contact)) return setErr(t("badEmail"));
    if (!resend && !captcha) return setErr(t("robotNeeded"));
    setBusy(true);
    try {
      await backend.sendCode(method, contact, captcha);
      setStep("code");
      setWait(config.resendSeconds);
      if (resend) setInfo(t("resent"));
    } catch {
      setErr(t("sendFailed"));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErr("");
    if (code.length !== 6) return setErr(t("wrongCode"));
    setBusy(true);
    try {
      await backend.verifyCode(method, contact, code);
      const { session, profile } = await refresh();
      router.replace(nextStep(session, profile));
    } catch {
      setErr(t("wrongCode"));
      setBusy(false);
    }
  };

  if (step === "code") {
    return (
      <div className="screen bg-cream">
        <TopBar title={t("codeTitle")} right={<LangSwitch dark />} />
        <DemoBanner />
        <Page>
          <form onSubmit={verify} className="space-y-4">
            <p className="text-[16px]">{t("codeSentTo", { to: contact })}</p>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">{t("codeLabel")}</span>
              <input
                ref={codeRef}
                className="field text-center text-2xl tracking-[0.5em]"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                value={code}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setCode(v);
                }}
              />
            </label>
            <ErrorText>{err}</ErrorText>
            {info && <p className="text-sm text-green">{info}</p>}
            <button className="btn btn-primary w-full" disabled={busy || code.length !== 6}>
              {busy ? t("loading") : t("verify")}
            </button>
          </form>
          <div className="mt-6 flex flex-col items-center gap-2">
            <button className="btn btn-ghost" disabled={wait > 0 || busy} onClick={() => send(true)}>
              {wait > 0 ? t("resendIn", { s: wait }) : t("resend")}
            </button>
            {other && (
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setMethod(other);
                  setStep("contact");
                  setCode("");
                  setErr("");
                }}
              >
                {t("useOther", { m: methodName(other) })}
              </button>
            )}
            <button
              className="btn btn-ghost text-muted"
              onClick={() => {
                setStep("contact");
                setCode("");
                setErr("");
              }}
            >
              {t("changeContact")}
            </button>
          </div>
        </Page>
      </div>
    );
  }

  return (
    <div className="screen bg-cream">
      <TopBar title={t("loginTitle")} back="/" right={<LangSwitch dark />} />
      <DemoBanner />
      <Page>
        <p className="mb-4 text-[16px] text-muted">{t("loginSub")}</p>
        {methods.length > 1 && (
          <div role="radiogroup" className="mb-4 grid grid-cols-2 gap-2">
            {methods.map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={method === m}
                onClick={() => {
                  setMethod(m);
                  setErr("");
                }}
                className="opt flex items-center justify-center gap-2 font-semibold"
              >
                {m === "whatsapp" ? <MessageCircle size={20} /> : <Mail size={20} />}
                {methodName(m)}
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="space-y-4"
        >
          {method === "whatsapp" ? (
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">{t("phoneLabel")}</span>
              <input
                className="field"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder={t("phonePh")}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>
          ) : (
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">{t("emailLabel")}</span>
              <input
                className="field"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                placeholder={t("emailPh")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          )}
          <RobotCheck onToken={setCaptcha} />
          <ErrorText>{err}</ErrorText>
          <button className="btn btn-primary w-full" disabled={busy}>
            {busy ? t("sending") : t("sendCode")}
          </button>
        </form>
      </Page>
    </div>
  );
}
