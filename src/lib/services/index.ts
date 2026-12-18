import { config } from "../config";
import { demoBackend } from "./demo";
import type { Backend } from "./types";

/**
 * Pick the backend from NEXT_PUBLIC_BACKEND.
 * The Supabase backend is added in the "Supabase" step; until then "demo" is used.
 */
export function getBackend(): Backend {
  switch (config.backend) {
    case "demo":
    default:
      return demoBackend;
  }
}

export const backend = getBackend();
export type { Backend, PromptFilter } from "./types";
