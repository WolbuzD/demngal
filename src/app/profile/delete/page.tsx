"use client";
/* Screen 13: Delete my account (explain what is deleted / kept, confirm with a fresh code) */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Gate } from "@/components/Gate";
import { Card, DemoBanner, ErrorText, Page, TopBar } from "@/components/ui";
import { stopAll } from "@/lib/audio/player";
import { backend } from "@/lib/services";

export default function DeletePage() {
  return (
    <Gate need="app">
      <Delete />
    </Gate>
  );
}

function Delete() {
  const { t, session, refresh } = useApp();
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <div className="screen bg-cream">
        <Page className="space-y-4 pt-16 text-center">
          <p className="text-lg">{t("delDone")}</p>
          <button className="btn btn-primary" onClick={async () => {
              await refresh();
              router.replace("/");
            }}>
            {t("close")}
          </button>
        </Page>
      </div>
    );
  }

  return (
    <div className="screen bg-cream">
      <TopBar title={t("delTitle")} back="/profile" />
      <DemoBanner />
      <Page className="space-y-4">
        <Card className="space-y-3 text-[16px]">
          <p>{t("delWeDelete")}</p>
          <p>{t("delWeKeep")}</p>
        </Card>
        <p>{t("delCodeInfo", { to: session?.contact ?? "" })}</p>
        {!sent ? (
          <button
            className="btn btn-outline w-full"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await backend.sendDeleteCode();
              setSent(true);
              setBusy(false);
            }}
          >
            {t("delSendCode")}
          </button>
        ) : (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setErr("");
              setBusy(true);
              try {
                stopAll();
                await backend.deleteAccount(code);
                setDone(true);
              } catch {
                setErr(t("wrongCode"));
                setBusy(false);
              }
            }}
          >
            <input
              className="field text-center text-2xl tracking-[0.5em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              aria-label={t("codeLabel")}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
            <ErrorText>{err}</ErrorText>
            <button className="btn btn-danger w-full" disabled={busy || code.length !== 6}>
              {t("delConfirm")}
            </button>
          </form>
        )}
      </Page>
    </div>
  );
}
