import type { AdminBackend } from "../admin/types";
import { config } from "../config";
import { demoAdmin } from "./demo/admin";

/** Admin backend, chosen like the contributor one. Supabase version comes in the Supabase step. */
export const adminBackend: AdminBackend = config.backend === "demo" ? demoAdmin : demoAdmin;
