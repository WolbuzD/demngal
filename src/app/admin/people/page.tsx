"use client";
/*
 * A4 Speakers: nickname + hidden spk_ id, give or remove Expert / Studio,
 * Trusted expert, not-usable rate, train/dev/test split per speaker, freeze split.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, H1, Panel, Toggle } from "@/components/admin/ui";
import { countryName } from "@/lib/countries";
import type { AdminSettings, Speaker, Split, Submission } from "@/lib/admin/types";
import { adminBackend } from "@/lib/services/admin";
import type { Role } from "@/lib/types";

const READS = { pular: "reads Pular", other: "reads FR/EN", none: "doesn't read" } as const;

export default function PeoplePage() {
  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [subs, setSubs] = useState<Submission[]>([]);
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [warn, setWarn] = useState<string | null>(null);
  const [confirm, setConfirm] = useState("");
  const [q, setQ] = useState("");

  const reload = useCallback(async () => {
    const [sp, su, st] = await Promise.all([adminBackend.listSpeakers(), adminBackend.listSubmissions(), adminBackend.getSettings()]);
    setSpeakers(sp);
    setSubs(su);
    setSettings(st);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once
    void reload();
  }, [reload]);

  const stats = useMemo(() => {
    const m = new Map<string, { total: number; ok: number; bad: number }>();
    for (const s of subs) {
      const x = m.get(s.speakerId) ?? { total: 0, ok: 0, bad: 0 };
      x.total++;
      if (s.status === "approved" || s.status === "speech_only") x.ok++;
      if (s.status === "bin") x.bad++;
      m.set(s.speakerId, x);
    }
    return m;
  }, [subs]);

  const splitCount = (sp: Split) => speakers.filter((s) => s.split === sp).length;

  const setRole = async (s: Speaker, role: Role, on: boolean) => {
    if (on && s.reads !== "pular") setWarn(`${s.nickname} said they don't read Pular. Experts and Studio need to read Pular.`);
    else setWarn(null);
    const roles = on ? [...new Set([...s.roles, role])] : s.roles.filter((r) => r !== role);
    await adminBackend.updateSpeaker(s.speakerId, { roles });
    await reload();
  };

  const shown = speakers.filter((s) => !q.trim() || (s.nickname + " " + s.speakerId).toLowerCase().includes(q.trim().toLowerCase()));
  const frozen = settings?.splitFrozen ?? false;
  const word = frozen ? "UNFREEZE" : "FREEZE";

  return (
    <div className="max-w-6xl">
      <H1 sub="Only you see nicknames. The dataset uses the spk_ id only.">Speakers</H1>

      <Panel className="mb-3">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-[14px]">
            Split by speaker: <b>train {splitCount("train")}</b> · dev {splitCount("dev")} · test {splitCount("test")}
          </p>
          {frozen ? <Badge tone="blue">Split frozen: new speakers go to train</Badge> : <Badge>Split open</Badge>}
          <div className="ml-auto flex items-center gap-2">
            <input
              className="field w-36 min-h-10"
              placeholder={`Type ${word}`}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              aria-label={`Type ${word} to confirm`}
            />
            <button
              className="btn btn-outline min-h-10"
              disabled={confirm !== word}
              onClick={async () => {
                setSettings(await adminBackend.saveSettings({ splitFrozen: !frozen }));
                setConfirm("");
              }}
            >
              {frozen ? "Unfreeze split" : "Freeze split"}
            </button>
          </div>
        </div>
        <p className="mt-1 text-[12.5px] text-muted">
          Freeze once training starts, so dev/test voices never move into training. One voice is never in both training and testing.
        </p>
      </Panel>

      {warn && <p className="mb-3 rounded-lg bg-flag-yellow/40 px-3 py-2 text-[13.5px]">{warn}</p>}
      <input className="field mb-3 max-w-sm" placeholder="Search nickname or spk_ id" value={q} onChange={(e) => setQ(e.target.value)} />

      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[900px] text-[14px]">
          <thead className="bg-[#faf8f2] text-left text-[12.5px] text-muted">
            <tr>
              <th className="p-2.5">Speaker</th>
              <th className="p-2.5">Profile</th>
              <th className="p-2.5">Recordings</th>
              <th className="p-2.5">Not usable</th>
              <th className="p-2.5">Expert</th>
              <th className="p-2.5">Trusted</th>
              <th className="p-2.5">Studio</th>
              <th className="p-2.5">Split</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((s) => {
              const st = stats.get(s.speakerId) ?? { total: 0, ok: 0, bad: 0 };
              const badRate = st.total ? st.bad / st.total : 0;
              return (
                <tr key={s.speakerId}>
                  <td className="p-2.5">
                    <span className="block font-semibold">
                      {s.nickname} {!s.demo && <Badge tone="green">this phone</Badge>}
                    </span>
                    <code className="text-[12px] text-muted">{s.speakerId}</code>
                  </td>
                  <td className="p-2.5 text-[13px]">
                    {countryName(s.countryLive, "en")} (grew up {countryName(s.countryGrew, "en")})
                    <span className="block text-muted">
                      {s.gender.replace("no_say", "not said")} · {s.ageRange} · {READS[s.reads]}
                    </span>
                  </td>
                  <td className="p-2.5">
                    {st.total} <span className="text-muted">({st.ok} ok)</span>
                  </td>
                  <td className="p-2.5">{st.total ? <Badge tone={badRate > 0.3 ? "amber" : "grey"}>{Math.round(badRate * 100)}%</Badge> : "—"}</td>
                  <td className="p-2.5">
                    <Toggle on={s.roles.includes("expert")} label={`Expert ${s.nickname}`} onChange={(v) => setRole(s, "expert", v)} />
                  </td>
                  <td className="p-2.5">
                    <Toggle
                      on={s.trusted}
                      disabled={!s.roles.includes("expert")}
                      label={`Trusted ${s.nickname}`}
                      onChange={async (v) => {
                        await adminBackend.updateSpeaker(s.speakerId, { trusted: v });
                        await reload();
                      }}
                    />
                  </td>
                  <td className="p-2.5">
                    <Toggle on={s.roles.includes("studio")} label={`Studio ${s.nickname}`} onChange={(v) => setRole(s, "studio", v)} />
                  </td>
                  <td className="p-2.5">
                    <select
                      className="field min-h-9 w-24 px-2"
                      value={s.split}
                      disabled={frozen}
                      aria-label={`Split ${s.nickname}`}
                      onChange={async (e) => {
                        await adminBackend.updateSpeaker(s.speakerId, { split: e.target.value as Split });
                        await reload();
                      }}
                    >
                      <option>train</option>
                      <option>dev</option>
                      <option>test</option>
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[12.5px] text-muted">
        Trusted Expert: their work is approved without you, except about {Math.round((settings?.spotCheckShare ?? 0.15) * 100)}% picked at random for
        you to spot-check. Roles change for the person the next time they open the app.
      </p>
    </div>
  );
}
