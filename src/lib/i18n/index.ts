import en, { type Dict } from "./en";
import fr from "./fr";
import type { Lang } from "../types";

export const DICTS: Record<Lang, Dict> = { en, fr };
export type TKey = keyof Dict;
export type TFn = (key: TKey, vars?: Record<string, string | number>) => string;

export function makeT(lang: Lang): TFn {
  const d = DICTS[lang];
  return (key, vars) => {
    let s = d[key] ?? en[key] ?? String(key);
    if (vars) for (const k in vars) s = s.split("{" + k + "}").join(String(vars[k]));
    return s;
  };
}

/** Texts with several steps are stored as "step 1|step 2|step 3". */
export const steps = (s: string) => s.split("|");
