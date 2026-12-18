/**
 * Delete my account (screen 13). The phone has just re-entered a fresh code,
 * so the access token here is new. Steps:
 *  1. find who is asking from their token
 *  2. remove the nickname and unlink the speaker row (recordings stay, anonymous under spk_)
 *  3. delete the login itself (phone/email are gone from Supabase Auth)
 */
import { supabaseAdmin } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "no_token" }, { status: 401 });
  let admin;
  try {
    admin = supabaseAdmin();
  } catch {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return Response.json({ error: "bad_token" }, { status: 401 });
  // only accept a sign-in from the last 10 minutes (the delete code)
  const last = Date.parse(data.user.last_sign_in_at ?? "");
  if (!last || Date.now() - last > 10 * 60 * 1000) return Response.json({ error: "code_too_old" }, { status: 403 });

  const a = await admin.rpc("anonymise_speaker", { uid: data.user.id });
  if (a.error) return Response.json({ error: "anonymise_failed" }, { status: 500 });
  const d = await admin.auth.admin.deleteUser(data.user.id);
  if (d.error) return Response.json({ error: "delete_failed" }, { status: 500 });
  return Response.json({ ok: true });
}
