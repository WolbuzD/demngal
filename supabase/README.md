# Supabase setup (one time)

Everything here is done in the Supabase dashboard of the **Demngal** project.
Keys never go in chat, in GitHub or in documents: only in Vercel and Bitwarden.

## 1. Create the database

1. Open **SQL Editor** → **New query**.
2. Paste the whole of [`setup.sql`](setup.sql) → **Run**. It makes the tables,
   the two audio folders (storage buckets) and the security rules.
   Running it again is safe.
3. New query, paste [`seed.sql`](seed.sql) → **Run**. It adds the starter
   French/English prompts (no Pular text: read-aloud and Studio lines are
   added later by you, with checked Pular).
4. Then run the update files in order, each in a new query:
   `002_ai_drafts.sql`, `003_service_role_grants.sql`, `004_studio_and_today.sql`,
   `005_studio_record_again.sql`.

## 2. Email login with a 6-digit code

1. **Authentication → Sign In / Providers → Email**: keep "Enable magic links
   and email OTP" on. Set **Email OTP length = 6** and **Email OTP
   expiration = 600** (10 minutes). Save.
2. **Authentication → Emails → SMTP Settings** → enable custom SMTP (Resend).
   Supabase only lets you edit the email templates after this step.
   Host `smtp.resend.com`, port `465`, username `resend`, password = your
   Resend API key, sender email `no-reply@demngalpular.com`, sender name
   `Ɗemngal`. (Supabase's built-in email only sends a few emails per hour.)
3. **Authentication → Emails → Templates**: in **both** "Magic link or OTP" and
   "Confirm signup", paste [`email-templates/code.html`](email-templates/code.html)
   as the body and use the subject `Ɗemngal: votre code / your code`.
   (Without this, Supabase sends a link instead of a code and login fails.)

## 3. Your admin account

1. **Authentication → Users → Add user → Create new user**: your email, a
   strong password, tick **Auto Confirm User**.
2. **SQL Editor**, run (with your email):

   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'YOUR-EMAIL';
   ```

## 4. Vercel

**Vercel → demngal → Settings → Environment Variables**:

| Name | Value | Environments |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL (Supabase **Connect** button) | all |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` (Project Settings → API Keys) | all |
| `SUPABASE_SECRET_KEY` | `sb_secret_…`, mark **Sensitive** | all |
| `NEXT_PUBLIC_BACKEND` | `supabase` | **Preview only** for now |
| `NEXT_PUBLIC_LOGIN_METHODS` | `email` (WhatsApp comes later) | Preview only |
| `GOOGLE_TTS_API_KEY` | Google Cloud key "demngal-tts" (Text-to-Speech only), mark **Sensitive** | all |
| `GOOGLE_TTS_VOICE_FR` / `GOOGLE_TTS_VOICE_EN` | optional, e.g. `fr-FR-Chirp3-HD-Charon` (default `…-Chirp3-HD-Leda`) | all |
| `GOOGLE_TTS_RATE` | optional speaking speed, default `0.9` | all |

Prompt audio: Admin → Prompts → "Make audio" (one prompt) or "Make all missing
audio". The server asks Google Text-to-Speech for fr.mp3 + en.mp3 and stores them
in the `prompt-audio` bucket; the 🔊 button plays them (phone voice if missing).
Prompts added with the form get their audio right away.

Production keeps the demo until we launch. After changing variables, redeploy
(Deployments → ⋯ → Redeploy) so the app picks them up.

## Later

- WhatsApp codes: Authentication → Sign In / Providers → Phone → Twilio,
  once the WhatsApp sender is approved.
- Robot check: Cloudflare Turnstile key in Authentication → Attack Protection,
  and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in Vercel.
- AI drafts fill `ai_draft` / `second_draft` on each recording (ASR step).
