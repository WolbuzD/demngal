"use client";
/*
 * A3 Prompts: add or edit in a form, or import a CSV. Audience decides which
 * chat gets the prompt (everyone = main chat, experts = translate tasks,
 * studio = Pular lines). Each prompt gets FR + EN read-aloud audio
 * (Google Cloud TTS on the server in the real app).
 */
import { Pencil, Plus, Upload, Volume2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, H1, Panel, Toggle, parseCSV } from "@/components/admin/ui";
import { ErrorText } from "@/components/ui";
import type { AdminPrompt, Audience } from "@/lib/admin/types";
import { SCENES } from "@/lib/demo-data";
import { adminBackend } from "@/lib/services/admin";
import type { PromptKind } from "@/lib/types";

const KINDS: PromptKind[] = ["word", "sentence", "picture", "story", "read", "studio"];
const AUD: Audience[] = ["everyone", "experts", "studio"];
/** Which kinds make sense for each audience. */
const KINDS_FOR: Record<Audience, PromptKind[]> = {
  everyone: ["word", "sentence", "picture", "story", "read"],
  experts: ["sentence", "story"],
  studio: ["studio"],
};

/** Studio lines and read-aloud prompts show Pular text, so they have no FR/EN 🔊 audio. */
const needsAudio = (p: Pick<AdminPrompt, "audience" | "kind">) => p.audience !== "studio" && p.kind !== "read";

type Form = { kind: PromptKind; audience: Audience; en: string; fr: string; pular: string; topic: string; scene: string };
const EMPTY: Form = { kind: "sentence", audience: "everyone", en: "", fr: "", pular: "", topic: "", scene: "" };

export default function PromptsPage() {
  const [list, setList] = useState<AdminPrompt[]>([]);
  const [aud, setAud] = useState<Audience | "all">("all");
  const [kind, setKind] = useState<PromptKind | "all">("all");
  const [showOld, setShowOld] = useState(false);
  const [editing, setEditing] = useState<{ id?: string; f: Form } | null>(null);
  const [csv, setCsv] = useState(false);
  const [busyAudio, setBusyAudio] = useState<string | null>(null);
  const [bulk, setBulk] = useState<{ done: number; total: number; failed: number } | null>(null);
  const missing = list.filter((p) => needsAudio(p) && !p.replacedBy && (p.audioState.fr === "missing" || p.audioState.en === "missing"));

  /** "Make all missing": one prompt at a time, so a slow or failing one doesn't block the rest. */
  async function makeAllMissing() {
    const todo = [...missing];
    let failed = 0;
    let lastError = "";
    setBulk({ done: 0, total: todo.length, failed: 0 });
    for (let i = 0; i < todo.length; i++) {
      try {
        await adminBackend.generatePromptAudio(todo[i].id);
      } catch (e) {
        failed++;
        lastError = e instanceof Error ? e.message : String(e);
      }
      setBulk({ done: i + 1, total: todo.length, failed });
    }
    await reload();
    setBulk(null);
    if (failed) alert(`${failed} of ${todo.length} failed. Last error: ${lastError}`);
  }

  const reload = useCallback(async () => setList(await adminBackend.listPrompts()), []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const shown = useMemo(
    () => list.filter((p) => (aud === "all" || p.audience === aud) && (kind === "all" || p.kind === kind) && (showOld || !p.replacedBy)),
    [list, aud, kind, showOld],
  );

  return (
    <div className="max-w-5xl">
      <H1 sub="Prompts in French and English. Pular text only for Studio lines and read-aloud sentences.">Prompts</H1>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button className="btn btn-primary min-h-10" onClick={() => setEditing({ f: { ...EMPTY } })}>
          <Plus size={18} /> Add prompt
        </button>
        <button className="btn btn-outline min-h-10" onClick={() => setCsv(true)}>
          <Upload size={18} /> Import CSV
        </button>
        {(missing.length > 0 || bulk) && (
          <button className="btn btn-outline min-h-10" disabled={!!bulk} onClick={() => void makeAllMissing()}>
            <Volume2 size={18} />{" "}
            {bulk ? `Making audio ${bulk.done}/${bulk.total}…` : `Make all missing audio (${missing.length})`}
          </button>
        )}
        <select className="field w-auto min-h-10" value={aud} onChange={(e) => setAud(e.target.value as Audience | "all")} aria-label="Audience">
          <option value="all">All audiences</option>
          {AUD.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select className="field w-auto min-h-10" value={kind} onChange={(e) => setKind(e.target.value as PromptKind | "all")} aria-label="Kind">
          <option value="all">All kinds</option>
          {KINDS.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-[14px]">
          <input type="checkbox" checked={showOld} onChange={(e) => setShowOld(e.target.checked)} /> Show old versions
        </label>
      </div>

      {editing && (
        <PromptForm
          initial={editing.f}
          editId={editing.id}
          uses={editing.id ? list.find((p) => p.id === editing.id)?.uses ?? 0 : 0}
          onCancel={() => setEditing(null)}
          onSaved={async (id) => {
            setEditing(null);
            await reload();
            // new or changed text → make its audio right away (if it fails, "Make audio" stays as a retry)
            const p = (await adminBackend.listPrompts()).find((x) => x.id === id);
            if (p && needsAudio(p) && (p.audioState.fr === "missing" || p.audioState.en === "missing")) {
              setBusyAudio(id);
              try {
                await adminBackend.generatePromptAudio(id);
              } catch {
                /* shown as "missing" with the Make audio button */
              }
              setBusyAudio(null);
              await reload();
            }
          }}
        />
      )}
      {csv && (
        <CsvImport
          existing={list}
          onClose={() => setCsv(false)}
          onDone={async () => {
            setCsv(false);
            await reload();
          }}
        />
      )}

      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[760px] text-[14px]">
          <thead className="bg-[#faf8f2] text-left text-[12.5px] text-muted">
            <tr>
              <th className="p-2.5">ID</th>
              <th className="p-2.5">Kind · audience</th>
              <th className="p-2.5">French / English</th>
              <th className="p-2.5">Audio</th>
              <th className="p-2.5">Uses</th>
              <th className="p-2.5">Active</th>
              <th className="p-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((p) => (
              <tr key={p.id} className={p.replacedBy ? "opacity-50" : ""}>
                <td className="p-2.5 align-top font-mono text-[12.5px]">
                  {p.id}
                  {p.replacedBy && <span className="block text-[11px]">→ {p.replacedBy}</span>}
                </td>
                <td className="p-2.5 align-top">
                  <Badge>{p.kind}</Badge> <Badge tone={p.audience === "everyone" ? "green" : "blue"}>{p.audience}</Badge>
                  <span className="mt-1 block text-[12px] text-muted">{p.topic}</span>
                </td>
                <td className="max-w-[340px] p-2.5 align-top">
                  {p.pular && <span className="block font-semibold">{p.pular}</span>}
                  <span className="block">{p.fr}</span>
                  <span className="block text-muted">{p.en}</span>
                </td>
                <td className="p-2.5 align-top">
                  {!needsAudio(p) ? (
                    <span className="text-[12px] text-muted">not needed</span>
                  ) : (
                    <>
                      <span className="block text-[12px]">
                        FR <AudioState s={p.audioState.fr} /> · EN <AudioState s={p.audioState.en} />
                      </span>
                      {(p.audioState.fr === "missing" || p.audioState.en === "missing") && (
                        <button
                          className="mt-1 inline-flex min-h-8 items-center gap-1 text-[12.5px] font-semibold text-green underline disabled:opacity-50"
                          disabled={busyAudio === p.id}
                          onClick={async () => {
                            setBusyAudio(p.id);
                            try {
                              await adminBackend.generatePromptAudio(p.id);
                            } catch (e) {
                              alert(e instanceof Error ? e.message : "Could not make the audio.");
                            }
                            setBusyAudio(null);
                            await reload();
                          }}
                        >
                          <Volume2 size={14} /> {busyAudio === p.id ? "Making…" : "Make audio"}
                        </button>
                      )}
                    </>
                  )}
                </td>
                <td className="p-2.5 align-top">{p.uses}</td>
                <td className="p-2.5 align-top">
                  <Toggle
                    on={p.active}
                    disabled={!!p.replacedBy}
                    label={`Active ${p.id}`}
                    onChange={async (v) => {
                      await adminBackend.setPromptActive(p.id, v);
                      await reload();
                    }}
                  />
                </td>
                <td className="p-2.5 align-top">
                  {!p.replacedBy && (
                    <button
                      aria-label={`Edit ${p.id}`}
                      className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-cream"
                      onClick={() =>
                        setEditing({ id: p.id, f: { kind: p.kind, audience: p.audience, en: p.en, fr: p.fr, pular: p.pular ?? "", topic: p.topic, scene: p.scene ?? "" } })
                      }
                    >
                      <Pencil size={16} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[12.5px] text-muted">
        Audio: the server makes one MP3 per language (French + English) with Google Cloud Text-to-Speech, and the 🔊 button plays it. Prompts you add
        with the form get their audio right away; after a CSV import, use &quot;Make all missing audio&quot;. In the demo the files are only marked as made.
      </p>
    </div>
  );
}

function AudioState({ s }: { s: "missing" | "tts" | "human" }) {
  return s === "missing" ? <Badge tone="amber">missing</Badge> : s === "tts" ? <Badge tone="green">TTS</Badge> : <Badge tone="blue">human</Badge>;
}

function PromptForm({
  initial,
  editId,
  uses,
  onCancel,
  onSaved,
}: {
  initial: Form;
  editId?: string;
  uses: number;
  onCancel: () => void;
  onSaved: (id: string) => void;
}) {
  const [f, setF] = useState<Form>(initial);
  const [err, setErr] = useState("");
  const set = (patch: Partial<Form>) => setF((x) => ({ ...x, ...patch }));
  const needsPular = f.audience === "studio" || f.kind === "read";
  const kinds = KINDS_FOR[f.audience];

  const save = async () => {
    setErr("");
    if (!kinds.includes(f.kind)) return setErr(`"${f.kind}" is not allowed for ${f.audience}.`);
    if (!needsPular && (!f.en.trim() || !f.fr.trim())) return setErr("Write both the French and the English.");
    if (needsPular && !f.pular.trim()) return setErr("Studio lines and read-aloud prompts need the verified Pular text.");
    if (f.kind === "picture" && !f.scene) return setErr("Pick a picture.");
    const saved = await adminBackend.savePrompt({ ...f, scene: f.kind === "picture" ? f.scene : undefined }, editId);
    onSaved(saved.id);
  };

  return (
    <Panel className="mb-4 space-y-3">
      <h2 className="font-semibold">{editId ? `Edit ${editId}` : "New prompt"}</h2>
      {editId && uses > 0 && (
        <p className="rounded-lg bg-flag-yellow/30 px-3 py-2 text-[13px]">
          {uses} recording(s) answered this prompt. Saving creates a new version ({editId.replace(/-v\d+$/, "")}-v2…); the old one stays linked to those recordings.
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-3">
        <label className="block">
          <span className="text-[13px] font-semibold">Audience</span>
          <select
            className="field"
            value={f.audience}
            onChange={(e) => {
              const a = e.target.value as Audience;
              set({ audience: a, kind: KINDS_FOR[a].includes(f.kind) ? f.kind : KINDS_FOR[a][0] });
            }}
          >
            {AUD.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-[13px] font-semibold">Kind</span>
          <select className="field" value={f.kind} onChange={(e) => set({ kind: e.target.value as PromptKind })}>
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-[13px] font-semibold">Topic</span>
          <input className="field" value={f.topic} placeholder="health, market…" onChange={(e) => set({ topic: e.target.value })} />
        </label>
      </div>
      <label className="block">
        <span className="text-[13px] font-semibold">French</span>
        <textarea className="field min-h-20 py-2" value={f.fr} onChange={(e) => set({ fr: e.target.value })} />
      </label>
      <label className="block">
        <span className="text-[13px] font-semibold">English</span>
        <textarea className="field min-h-20 py-2" value={f.en} onChange={(e) => set({ en: e.target.value })} />
      </label>
      {needsPular && (
        <label className="block">
          <span className="text-[13px] font-semibold">Verified Pular text (what they will read)</span>
          <textarea className="field min-h-20 py-2" lang="ff" spellCheck={false} value={f.pular} onChange={(e) => set({ pular: e.target.value })} />
        </label>
      )}
      {f.kind === "picture" && (
        <div>
          <span className="text-[13px] font-semibold">Picture</span>
          <div className="mt-1 flex flex-wrap gap-2">
            {Object.keys(SCENES).map((k) => (
              <button key={k} aria-pressed={f.scene === k} onClick={() => set({ scene: k })} className="opt min-h-10 px-3 text-[13.5px]">
                {k}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[12px] text-muted">Photo upload comes with Supabase storage.</p>
        </div>
      )}
      <ErrorText>{err}</ErrorText>
      <div className="flex gap-2">
        <button className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn btn-primary" onClick={save}>
          Save
        </button>
      </div>
    </Panel>
  );
}

const CSV_HEAD = ["kind", "audience", "fr", "en", "pular_text", "topic"];

function CsvImport({ existing, onClose, onDone }: { existing: AdminPrompt[]; onClose: () => void; onDone: () => void }) {
  const [rows, setRows] = useState<{ f: Form; problem?: string }[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const read = async (file: File) => {
    setErr("");
    const data = parseCSV(await file.text());
    if (!data.length) return setErr("The file is empty.");
    const head = data[0].map((h) => h.trim().toLowerCase());
    const col = (n: string) => head.indexOf(n);
    if (col("fr") < 0 || col("en") < 0 || col("kind") < 0) return setErr(`Header must include: ${CSV_HEAD.join(", ")}`);
    // studio / read prompts are identified by their Pular text, the rest by FR + EN
    const keyOf = (x: { fr: string; en: string; pular?: string }) => (x.pular ? "p|" + x.pular : x.fr + "|" + x.en).toLowerCase();
    const seen = new Set(existing.map((p) => keyOf({ fr: p.fr, en: p.en, pular: p.audience === "studio" || p.kind === "read" ? p.pular : undefined })));
    setRows(
      data.slice(1).map((r) => {
        const get = (n: string) => (col(n) >= 0 ? (r[col(n)] ?? "").trim() : "");
        const f: Form = {
          kind: (get("kind") || "sentence") as PromptKind,
          audience: (get("audience") || "everyone") as Audience,
          fr: get("fr"),
          en: get("en"),
          pular: get("pular_text"),
          topic: get("topic"),
          scene: "",
        };
        let problem: string | undefined;
        if (!AUD.includes(f.audience)) problem = "unknown audience";
        else if (!KINDS_FOR[f.audience].includes(f.kind)) problem = `kind not allowed for ${f.audience}`;
        else if (f.kind === "picture") problem = "pictures: add them in the form";
        else if ((f.audience === "studio" || f.kind === "read") && !f.pular) problem = "needs pular_text";
        else if (f.audience !== "studio" && f.kind !== "read" && (!f.fr || !f.en)) problem = "needs fr and en";
        const key = keyOf({ fr: f.fr, en: f.en, pular: f.audience === "studio" || f.kind === "read" ? f.pular : undefined });
        if (!problem && seen.has(key)) problem = "duplicate, skipped";
        if (!problem) seen.add(key);
        return { f, problem };
      }),
    );
  };

  const good = rows.filter((r) => !r.problem);
  return (
    <Panel className="mb-4 space-y-3">
      <h2 className="font-semibold">Import prompts from CSV</h2>
      <p className="text-[13px] text-muted">
        Columns: <code>{CSV_HEAD.join(",")}</code>. kind = word / sentence / story / read / studio; audience = everyone / experts / studio. pular_text only for
        studio and read. Duplicates are skipped.
      </p>
      <input type="file" accept=".csv,text/csv" onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} />
      <ErrorText>{err}</ErrorText>
      {rows.length > 0 && (
        <div className="max-h-72 overflow-auto rounded-xl border border-line">
          <table className="w-full text-[13px]">
            <tbody className="divide-y divide-line">
              {rows.map((r, i) => (
                <tr key={i} className={r.problem ? "bg-[#fbdada]/40" : ""}>
                  <td className="p-2">{r.f.kind}</td>
                  <td className="p-2">{r.f.audience}</td>
                  <td className="p-2">{r.f.pular || r.f.fr}</td>
                  <td className="p-2 text-muted">{r.problem ?? "ok"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex gap-2">
        <button className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          className="btn btn-primary"
          disabled={!good.length || busy}
          onClick={async () => {
            setBusy(true);
            for (const r of good) await adminBackend.savePrompt(r.f);
            onDone();
          }}
        >
          Import {good.length} prompt(s)
        </button>
      </div>
    </Panel>
  );
}
