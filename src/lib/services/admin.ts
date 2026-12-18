import type { AdminBackend } from "../admin/types";
import { config } from "../config";
import { demoAdmin } from "./demo/admin";
import { supabaseAdmin } from "./supabase/admin";

/** Admin backend, chosen like the contributor one (NEXT_PUBLIC_BACKEND). */
export const adminBackend: AdminBackend = config.backend === "supabase" ? supabaseAdmin : demoAdmin;
