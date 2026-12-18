"use client";
/* A5 Export: metadata.csv and text pairs by purpose tag (asr, mt, tts). Verified items only, no contact info. */
import { Download } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge, H1, Panel, csvCell, downloadFile } from "@/components/admin/ui";
import { exportRows } from "@/lib/admin/export";
import type { ExportRow, Speaker, Submission } from "@/lib/admin/types";
import { adminBackend } from "@/lib/services/admin";

type P = "all" | "asr" | "mt" | "tts";

function toCSV(rows: Record<string, unknown>[], head: string[]) {
  return [head.join(","), ...rows.map((r) => head.map((h) => csvCell(r[h])).join(","))].join("\n") + "\n";
}

export default function ExportPage() {
  const [subs, setSubs] = useState<Submission[]>([]);
  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [p, setP] = useState<P>("all");
  const [partly, setPartly] = useState(false);
  const [format, setFormat] = useState<"csv" | "json">("csv");

  useEffect(() => {
    void Promise.all([adminBackend.listSubmissions(), adminBackend.listSpeakers()]).then(([a, b]) => {
      setSubs(a);
      setSpeakers(b);
    });
  }, []);

  const all = useMemo(() => exportRows(subs, speakers, partly), [subs, speakers, partly]);
  const rows = all.filter((r) => p === "all" || r.purpose.split("+").includes(p));
  const pairs = all.filter((r) => r.purpose.includes("mt"));
  const head = (all[0] ? Object.keys(all[0]) : []) as (keyof ExportRow)[];
  const stamp = new Date().toISOString().slice(0, 10);

  const pairHead = ["clip_id", "speaker_id", "split", "pular_text", "fr_text", "en_text", "meaning_check"];

  return (
    <div className="max-w-6xl">
      <H1 sub="Only verified recordings. The dataset uses spk_ ids; nicknames, phone numbers and emails are never exported.">Export</H1>
      <Panel className="mb-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(["all", "asr", "mt", "tts"] as P[]).map((k) => (
            <button key={k} aria-pressed={p === k} onClick={() => setP(k)} className={`min-h-9 rounded-full px-3 text-[13.5px] font-semibold ${p === k ? "bg-green text-white" : "border border-line bg-white"}`}>
              {k === "all" ? "All" : k.toUpperCase()} <span className="opacity-70">{k === "all" ? all.length : all.filter((r) => r.purpose.split("+").includes(k)).length}</span>
            </button>
          ))}
          <label className="ml-2 flex items-center gap-2 text-[14px]">
            <input type="checkbox" checked={partly} onChange={(e) => setPartly(e.target.checked)} /> Count &quot;Partly&quot; meaning checks as pairs
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="field w-auto min-h-10" value={format} onChange={(e) => setFormat(e.target.value as "csv" | "json")} aria-label="Format">
            <option value="csv">CSV</option>
            <option value="json">JSON</option>
          </select>
          <button
            className="btn btn-primary min-h-10"
            disabled={!rows.length}
            onClick={() =>
              format === "csv"
                ? downloadFile(`metadata_${p}_${stamp}.csv`, toCSV(rows as unknown as Record<string, unknown>[], head), "text/csv")
                : downloadFile(`metadata_${p}_${stamp}.json`, JSON.stringify(rows, null, 2), "application/json")
            }
          >
            <Download size={17} /> metadata ({rows.length})
          </button>
          <button
            className="btn btn-outline min-h-10"
            disabled={!pairs.length}
            onClick={() =>
              format === "csv"
                ? downloadFile(`text_pairs_${stamp}.csv`, toCSV(pairs as unknown as Record<string, unknown>[], pairHead), "text/csv")
                : downloadFile(`text_pairs_${stamp}.json`, JSON.stringify(pairs.map((r) => Object.fromEntries(pairHead.map((h) => [h, r[h as keyof ExportRow]]))), null, 2), "application/json")
            }
          >
            <Download size={17} /> text pairs ({pairs.length})
          </button>
        </div>
        <p className="text-[12.5px] text-muted">
          Rules: <Badge>asr</Badge> every verified main-chat recording, including &quot;speech only&quot;. <Badge>mt</Badge> word/sentence recordings whose meaning check is
          Yes (and Partly if ticked). <Badge>tts</Badge> approved Studio recordings. The audio files come as a zip from storage after the Supabase step.
        </p>
      </Panel>
      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full text-[12.5px]">
          <thead className="bg-[#faf8f2] text-left text-muted">
            <tr>
              {head.map((h) => (
                <th key={h} className="whitespace-nowrap p-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.slice(0, 50).map((r) => (
              <tr key={r.clip_id}>
                {head.map((h) => (
                  <td key={h} className="max-w-[220px] truncate whitespace-nowrap p-2">
                    {String(r[h])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 50 && <p className="mt-1 text-[12.5px] text-muted">Showing 50 of {rows.length}. The download has them all.</p>}
    </div>
  );
}
