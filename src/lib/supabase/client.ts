/**
 * The browser Supabase client. Uses only PUBLIC values (project URL +
 * publishable key). What a logged-in person can read or change is decided
 * by the security rules in supabase/setup.sql, not by this file.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase is not set up: add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  client = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  return client;
}

/** Throw the Supabase error if there is one, else return the data. */
export function must<T>(r: { data: T; error: { message: string; code?: string } | null }): T {
  if (r.error) {
    const e = new Error(r.error.message) as Error & { code?: string };
    e.code = r.error.code;
    throw e;
  }
  return r.data;
}
