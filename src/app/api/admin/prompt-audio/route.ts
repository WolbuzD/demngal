/**
 * Make the read-aloud audio of one prompt (admin only).
 *  1. check the caller is an admin (their login token + the "admins" table)
 *  2. send the French and English text to Google Cloud Text-to-Speech
 *  3. store fr.mp3 / en.mp3 in the public "prompt-audio" bucket
 *  4. save the links on the prompt; the Listen 🔊 button then plays them
 * The Google key (GOOGLE_TTS_API_KEY) and the Supabase secret key stay here
 * on the server. A language that already has a human recording is left alone.
 */
import { supabaseAdmin } from "@/lib/supabase/server";

type Lang = "fr" | "en";
const LOCALE: Record<Lang, string> = { fr: "fr-FR", en: "en-US" };
// Chirp 3: HD voices; change them in Vercel without a code change.
const voice = (l: Lang) =>
  (l === "fr" ? process.env.GOOGLE_TTS_VOICE_FR : process.env.GOOGLE_TTS_VOICE_EN) || `${LOCALE[l]}-Chirp3-HD-Leda`;
const RATE = Number(process.env.GOOGLE_TTS_RATE || "0.9");

async function synthesize(text: string, l: Lang, key: string): Promise<Uint8Array> {
  const res = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: LOCALE[l], name: voice(l) },
      audioConfig: { audioEncoding: "MP3", speakingRate: RATE },
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { audioContent?: string; error?: { message?: string } };
  if (!res.ok || !body.audioContent) throw new Error(`Google TTS (${l}): ${body.error?.message ?? res.status}`);
  return Uint8Array.from(Buffer.from(body.audioContent, "base64"));
}

export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "no_token" }, { status: 401 });
  const key = process.env.GOOGLE_TTS_API_KEY;
  if (!key) return Response.json({ error: "GOOGLE_TTS_API_KEY is not set on the server (Vercel)." }, { status: 503 });
  let db;
  try {
    db = supabaseAdmin();
  } catch {
    return Response.json({ error: "Supabase server key is not set." }, { status: 503 });
  }

  const { data: who, error: authErr } = await db.auth.getUser(token);
  if (authErr || !who.user) return Response.json({ error: "bad_token" }, { status: 401 });
  const adm = await db.from("admins").select("user_id").eq("user_id", who.user.id).maybeSingle();
  if (adm.error || !adm.data) return Response.json({ error: "not_admin" }, { status: 403 });

  const { id } = (await request.json().catch(() => ({}))) as { id?: string };
  if (!id || typeof id !== "string") return Response.json({ error: "no_prompt_id" }, { status: 400 });
  const pr = await db.from("prompts").select("*").eq("id", id).maybeSingle();
  if (pr.error || !pr.data) return Response.json({ error: "prompt_not_found" }, { status: 404 });
  const p = pr.data as Record<string, string | null>;
  if (p.audience === "studio") return Response.json({ error: "Studio prompts don't need audio." }, { status: 400 });

  const patch: Record<string, string> = {};
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/$/, "");
  try {
    for (const l of ["fr", "en"] as Lang[]) {
      const text = (p[l] ?? "").trim();
      if (!text || p[`audio_${l}_state`] === "human") continue;
      const mp3 = await synthesize(text, l, key);
      const path = `${id}/${l}.mp3`;
      const up = await db.storage.from("prompt-audio").upload(path, mp3, { contentType: "audio/mpeg", upsert: true });
      if (up.error) throw new Error(`Storage (${l}): ${up.error.message}`);
      // ?v= makes phones fetch the new file instead of an old cached one
      patch[`audio_${l}`] = `${base}/storage/v1/object/public/prompt-audio/${path}?v=${Date.now()}`;
      patch[`audio_${l}_state`] = "tts";
    }
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "tts_failed" }, { status: 502 });
  }
  if (Object.keys(patch).length) {
    const u = await db.from("prompts").update(patch).eq("id", id);
    if (u.error) return Response.json({ error: u.error.message }, { status: 500 });
  }
  return Response.json({ ok: true, made: Object.keys(patch).filter((k) => k.endsWith("_state")).length });
}
