# Ɗemngal Pular: contributor app

Phone-first web app (installable PWA) where Guinean Pular speakers record their voice to help build Pular speech and translation AI.
Plan and consent text: the signed-off "Ɗemngal Pular: app plan and consent text" doc (2026-12-18).

**Current state:** contributor side only, running on **demo data**. Nothing leaves the phone, no keys are needed. Demo login code: `123456`.
Admin pages, Supabase, the AI draft (ASR) server and real login codes come in the next steps.

## Screens (numbers from the plan)

| # | Screen | Route |
|---|---|---|
| 1 | Welcome | `/` |
| 2–3 | Log in (WhatsApp or email) + Enter code | `/login` |
| 4 | Consent (Listen, 18+ and agree ticks) | `/consent` |
| 5 | About you | `/about-you` |
| 6 | Add to home screen | `/install` |
| 7 | Chat list + daily goal | `/chats` |
| 8–10 | Main chat, recorder, sending | `/chats/main` |
| 11 | Microphone help | sheet in chats, and `/help/microphone` |
| 12 | My profile | `/profile` |
| 13 | Delete my account | `/profile/delete` |
| 14 | Help | `/help` |
| 15a | Experts chat (transcript box) | `/chats/experts` |
| 15b | Studio chat (voice consent first) | `/chats/studio` |

### Admin (Thierno only, English)

| # | Page | Route |
|---|---|---|
| — | Sign in | `/admin/login` (demo: `admin@demngalpular.com` / `demo-admin`) |
| A1 | Overview: hours vs V1 targets, speakers, read share, AI draft error rate | `/admin` |
| A2 | Review: 0.75× player, transcript box, meaning check, approve / reject reasons, bin, send to Studio | `/admin/review` |
| A3 | Prompts: form + CSV import, audience, active on/off, versions, read-aloud audio status | `/admin/prompts` |
| A4 | Speakers: roles (Expert / Studio), trusted Expert, not-usable rate, split per speaker, freeze | `/admin/people` |
| A5 | Export: metadata + text pairs by purpose (asr / mt / tts), CSV or JSON, no contact data | `/admin/export` |
| A6 | Settings: AI draft model names, daily goal, spot-check share, invite text | `/admin/settings` |

In demo mode the admin pages show 16 sample speakers plus the people and recordings made on the same phone, so you can record in the app and then review it in the admin.

In demo mode, **My profile** has a "Demo only" box to switch on the Expert and Studio roles for yourself, simulate a weak network, and reset the demo.

## Run it on your computer

Needs Node.js 20 or newer.

```bash
npm install
cp .env.example .env.local   # optional, defaults are fine
npm run dev                  # http://localhost:3000
```

The microphone only works on `https://` or `localhost`. To test on a phone, use the Vercel preview link (below).

Other commands: `npm run build` (production build), `npm run lint`.

## Preview on your phone with Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and pick **Import Git Repository** › `WolbuzD/demngal`
   (if it is not listed, click "Adjust GitHub App Permissions" and give Vercel access to this repo).
2. Framework is detected as **Next.js**. Leave every setting as it is. No environment variables are needed for the demo.
3. Click **Deploy**. Vercel then builds every branch and pull request and posts a **Preview** link on the pull request in GitHub.
4. Open that link on your phone (Safari on iPhone, Chrome on Android) and log in with code `123456`.

## Real database (Supabase)

Set `NEXT_PUBLIC_BACKEND=supabase` plus the Supabase keys to use the real
database instead of the demo. One-time setup steps: [supabase/README.md](supabase/README.md).

## How the code is organised

```
src/app/            one folder per screen (Next.js App Router)
src/components/     shared UI: recorder bar, voice note, transcript box, sheets…
src/lib/i18n/       en.ts and fr.ts: every text in the app, same keys in both
src/lib/services/   the Backend interface + demo/ (on-phone) implementation
src/lib/audio/      recorder (iPhone + Android), shared player, format helpers
src/lib/outbox.ts   saves each recording on the phone, uploads, retries when back online
src/lib/config.ts   all settings, read from NEXT_PUBLIC_ env vars
public/sw.js        service worker (installable, opens offline)
```

**Plugging in the real backend later:** screens only call the `Backend` interface in `src/lib/services/types.ts`.
The Supabase step adds `src/lib/services/supabase/` with the same methods and sets `NEXT_PUBLIC_BACKEND=supabase` in Vercel.
No screen changes are needed. Keys go into Vercel environment variables only, never into the code or chat.

## Recording on iPhone and Android

- Format is picked at run time: Android Chrome records `audio/webm` (Opus), iPhone Safari records `audio/mp4` (AAC). The server will convert to 16 kHz mono WAV.
- Recording starts from a tap (or hold), mic tracks are stopped after each take, and the volume meter's AudioContext is resumed on touch-end for iPhone.
- Live "too quiet / too loud" warning, max length per prompt type, minimum 0.6 s, and a quick level check after each take (stricter in Studio).
- Tested so far: full flow in desktop Chromium with a fake microphone. **Still to test on a real iPhone and Android phone.**
