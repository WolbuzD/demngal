/**
 * Demo prompt list shared by the contributor side and the admin pages, so a
 * prompt the admin adds or switches off in the demo shows up (or disappears)
 * in the chats on the same phone. In the real app this is the Supabase
 * "prompts" table.
 */
import type { AdminPrompt, Audience } from "../../admin/types";
import { DEMO_PROMPTS, DEMO_TRANSLATE } from "../../demo-data";
import { ls } from "../../util";

const KEY = "admin_prompts";

function seed(): AdminPrompt[] {
  const base: AdminPrompt[] = DEMO_PROMPTS.map((p) => ({
    ...p,
    audience: (p.kind === "studio" ? "studio" : "everyone") as Audience,
    active: true,
    uses: 0,
    audioState: { en: "missing", fr: "missing" },
  }));
  const translate: AdminPrompt[] = DEMO_TRANSLATE.map((x) => ({
    id: x.id,
    kind: x.size,
    en: x.en,
    fr: x.fr,
    topic: "everyday",
    audience: "experts",
    active: true,
    uses: 0,
    audioState: { en: "missing", fr: "missing" },
  }));
  return [...base, ...translate];
}

export function getPrompts(): AdminPrompt[] {
  const saved = ls.get<AdminPrompt[] | null>(KEY, null);
  if (saved) return saved;
  const s = seed();
  ls.set(KEY, s);
  return s;
}

export function setPrompts(list: AdminPrompt[]) {
  ls.set(KEY, list);
}

/** Prompts the contributor chats can use: active, not replaced by a newer version. */
export function activePrompts(audience: Audience): AdminPrompt[] {
  return getPrompts().filter((p) => p.active && !p.replacedBy && p.audience === audience);
}
