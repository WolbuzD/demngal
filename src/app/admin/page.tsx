"use client";
/* A1 Overview: hours vs V1 targets, speakers, read vs natural share, AI draft error rate. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, H1, Panel, Progress } from "@/components/admin/ui";
import { TARGETS, type Overview } from "@/lib/admin/types";
import { adminBackend } from "@/lib/services/admin";

export default function OverviewPage() {
  const [o, setO] = useState<Overview | null>(null);
  useEffect(() => {
    void adminBackend.overview().then(setO);
  }, []);
  if (!o) return null;
  const pct = (x: number) => Math.round(x * 100) + "%";
  return (
    <div className="max-w-4xl">
      <H1 sub="Only approved recordings count toward the targets. AI drafts never count as verified.">Overview</H1>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat n={o.pending} label="Waiting for review" href="/admin/review" />
        <Stat n={o.expertChecked} label="Checked by an Expert" href="/admin/review?f=expert" />
        <Stat n={o.speakers} label="Speakers" href="/admin/people" />
        <Stat n={o.bin} label="In the bin (7 days)" href="/admin/review?f=bin" />
      </div>
      <Panel className="space-y-4">
        <h2 className="font-semibold">V1 targets</h2>
        <Progress
          label="Speech (ASR) hours"
          value={o.hoursApproved}
          max={TARGETS.asrHours}
          note={`${o.hoursApproved.toFixed(2)} h of ${TARGETS.asrHours}–${TARGETS.asrHoursHigh} h · ${o.hoursPending.toFixed(2)} h waiting`}
        />
        <Progress label="Different speakers with approved speech" value={o.speakersWithApproved} max={TARGETS.speakers} note={`${o.speakersWithApproved} of ${TARGETS.speakers}+`} />
        <Progress label="Verified translation pairs" value={o.pairsVerified} max={TARGETS.pairs} note={`${o.pairsVerified} of ${TARGETS.pairs.toLocaleString("en")}`} />
        <Progress label="Studio voice (TTS) hours" value={o.ttsHours} max={TARGETS.ttsHours} note={`${o.ttsHours.toFixed(2)} h of ${TARGETS.ttsHours}–${TARGETS.ttsHoursHigh} h`} />
      </Panel>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Panel>
          <h2 className="font-semibold">Read vs natural speech</h2>
          <p className="mt-1 text-3xl font-bold text-green">{pct(o.readShare)}</p>
          <p className="text-[13.5px] text-muted">
            of approved speech is read aloud (Pular readers reading verified sentences). Keep it under {pct(TARGETS.readCap)} so the model learns natural speech.
          </p>
          {o.readShare > TARGETS.readCap && <Badge tone="amber">Above the cap: send fewer read prompts</Badge>}
        </Panel>
        <Panel>
          <h2 className="font-semibold">AI draft error rate (estimate)</h2>
          <p className="mt-1 text-3xl font-bold text-green">{o.aiChangedShare == null ? "—" : pct(o.aiChangedShare)}</p>
          <p className="text-[13.5px] text-muted">Share of words people changed in the AI draft before approving. It works like a live WER: lower means the model is getting better.</p>
        </Panel>
      </div>
    </div>
  );
}

function Stat({ n, label, href }: { n: number; label: string; href: string }) {
  return (
    <Link href={href} className="rounded-2xl border border-line bg-white p-3 hover:border-green">
      <p className="text-2xl font-bold text-green">{n}</p>
      <p className="text-[13px] text-muted">{label}</p>
    </Link>
  );
}
