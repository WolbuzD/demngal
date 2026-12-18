"use client";
/* Screen 5: About you (also used for "Edit my answers" from My profile) */
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Gate } from "@/components/Gate";
import { DemoBanner, ErrorText, LangSwitch, Page, TopBar } from "@/components/ui";
import { countryOptions } from "@/lib/countries";
import { backend } from "@/lib/services";
import type { AgeRange, Gender, ReadsPular } from "@/lib/types";
import { NICK_RE } from "@/lib/util";

const AGES: AgeRange[] = ["18-24", "25-34", "35-44", "45-54", "55+"];
const GENDERS: Gender[] = ["woman", "man", "no_say"];
const READS: ReadsPular[] = ["pular", "other", "none"];

export default function AboutYouPage() {
  return (
    <Gate need="consent">
      <AboutYou />
    </Gate>
  );
}

function AboutYou() {
  const { t, lang, profile, setProfile } = useApp();
  const router = useRouter();
  const editing = !!profile?.nickname;
  const [nick, setNick] = useState(profile?.nickname ?? "");
  const [checked, setChecked] = useState<{ nick: string; free: boolean } | null>(null);
  const [live, setLive] = useState(profile?.countryLive || "");
  const [grew, setGrew] = useState(profile?.countryGrew || "");
  const [gender, setGender] = useState<Gender | "">(editing ? profile!.gender : "");
  const [age, setAge] = useState<AgeRange | "">(editing ? profile!.ageRange : "");
  const [reads, setReads] = useState<ReadsPular | "">(editing ? profile!.reads : "");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const countries = useMemo(() => countryOptions(lang), [lang]);

  // check the nickname shortly after the person stops typing
  const trimmed = nick.trim();
  const valid = NICK_RE.test(trimmed);
  const nickState: "idle" | "checking" | "free" | "taken" | "bad" = !trimmed
    ? "idle"
    : !valid
      ? "bad"
      : checked?.nick === trimmed
        ? checked.free
          ? "free"
          : "taken"
        : "checking";
  useEffect(() => {
    if (!trimmed || !valid) return;
    let alive = true;
    const id = setTimeout(async () => {
      const free = await backend.isNicknameFree(trimmed);
      if (alive) setChecked({ nick: trimmed, free });
    }, 400);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [trimmed, valid]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!nick.trim() || !live || !grew || !gender || !age || !reads) return setErr(t("fillAll"));
    if (nickState === "bad") return setErr(t("nickBad"));
    if (nickState === "taken") return setErr(t("nickTaken"));
    setBusy(true);
    const n = nick.trim();
    if (!(await backend.isNicknameFree(n))) {
      setBusy(false);
      setChecked({ nick: n, free: false });
      return setErr(t("nickTaken"));
    }
    const p = await backend.saveProfile({ nickname: n, countryLive: live, countryGrew: grew, gender, ageRange: age, reads, uiLang: lang });
    setProfile(p);
    router.replace(editing ? "/profile" : "/install");
  };

  return (
    <div className="screen bg-cream">
      <TopBar title={t("aboutTitle")} back={editing ? "/profile" : undefined} right={<LangSwitch dark />} />
      <DemoBanner />
      <Page>
        <p className="mb-5 text-muted">{t("aboutSub")}</p>
        <form onSubmit={submit} className="space-y-6">
          <label className="block">
            <span className="mb-1 block font-semibold">{t("nickname")}</span>
            <input
              className="field"
              value={nick}
              autoCapitalize="none"
              autoComplete="nickname"
              spellCheck={false}
              maxLength={20}
              placeholder={t("nicknamePh")}
              onChange={(e) => setNick(e.target.value)}
              aria-describedby="nick-hint"
            />
            <span id="nick-hint" className="mt-1 block text-[13px] text-muted">
              {nickState === "taken" ? (
                <span className="font-medium text-flag-red">{t("nickTaken")}</span>
              ) : nickState === "bad" ? (
                <span className="font-medium text-flag-red">{t("nickBad")}</span>
              ) : nickState === "free" ? (
                <span className="inline-flex items-center gap-1 font-medium text-green">
                  <Check size={15} /> {t("nickFree")}
                </span>
              ) : (
                t("nicknameHint")
              )}
            </span>
          </label>

          <CountrySelect value={live} onChange={setLive} label={t("countryLive")} placeholder={t("chooseCountry")} countries={countries} />
          <CountrySelect value={grew} onChange={setGrew} label={t("countryGrew")} placeholder={t("chooseCountry")} countries={countries} />

          <fieldset>
            <legend className="mb-2 font-semibold">{t("gender")}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {GENDERS.map((g) => (
                <button type="button" key={g} aria-pressed={gender === g} onClick={() => setGender(g)} className="opt">
                  {t(`g_${g}`)}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 font-semibold">{t("ageRange")}</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {AGES.map((a) => (
                <button type="button" key={a} aria-pressed={age === a} onClick={() => setAge(a)} className="opt text-center">
                  {a.replace("-", "–")}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 font-semibold">{t("readsQ")}</legend>
            <div className="grid gap-2">
              {READS.map((r) => (
                <button type="button" key={r} aria-pressed={reads === r} onClick={() => setReads(r)} className="opt">
                  {t(`r_${r}`)}
                </button>
              ))}
            </div>
          </fieldset>

          <ErrorText>{err}</ErrorText>
          <button className="btn btn-primary w-full" disabled={busy}>
            {editing ? t("save") : t("finish")}
          </button>
        </form>
      </Page>
    </div>
  );
}

function CountrySelect({
  value,
  onChange,
  label,
  placeholder,
  countries,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder: string;
  countries: ReturnType<typeof countryOptions>;
}) {
  return (
    <label className="block">
      <span className="mb-1 block font-semibold">{label}</span>
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{placeholder}</option>
        <optgroup label="—">
          {countries.top.map(([c, n]) => (
            <option key={c} value={c}>
              {n}
            </option>
          ))}
        </optgroup>
        <optgroup label="A–Z">
          {countries.rest.map(([c, n]) => (
            <option key={c} value={c}>
              {n}
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  );
}
