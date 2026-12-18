import { config } from "../config";
import { demoBackend } from "./demo";
import { supabaseBackend } from "./supabase";
import type { Backend } from "./types";

/** Pick the backend from NEXT_PUBLIC_BACKEND: "demo" (default, all on the phone) or "supabase". */
export function getBackend(): Backend {
  return config.backend === "supabase" ? supabaseBackend : demoBackend;
}

export const backend = getBackend();
export type { Backend, PromptFilter } from "./types";
