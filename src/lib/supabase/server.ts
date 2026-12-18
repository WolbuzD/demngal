/**
 * Server-only Supabase client with the SECRET key. Never import this from
 * a page or component: the key must stay on the server (Vercel env var
 * SUPABASE_SECRET_KEY, no NEXT_PUBLIC_ prefix).
 */
import "server-only";
import { createClient } from "@supabase/supabase-js";

export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("supabase_not_configured");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
