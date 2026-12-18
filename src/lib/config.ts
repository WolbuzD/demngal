/**
 * App-wide settings. Everything that changes between "demo" and "real"
 * comes from environment variables, so no code change is needed later.
 *
 * NEXT_PUBLIC_* values are visible in the browser. Never put a secret
 * (API key, service-role key, auth token) in a NEXT_PUBLIC_ variable.
 */
export const config = {
  appName: "Ɗemngal Pular",
  appShortName: "Ɗemngal",
  contactEmail: "contact@demngalpular.com",

  /** "demo" = everything stays on this phone (no keys needed). "supabase" = real backend (later). */
  backend: (process.env.NEXT_PUBLIC_BACKEND ?? "demo") as "demo" | "supabase",

  /** Demo login code. Only used when backend = "demo". */
  demoCode: "123456",

  /** Demo admin login (demo only; the real admin account is made by hand in Supabase). */
  demoAdminEmail: "admin@demngalpular.com",
  demoAdminPassword: "demo-admin",

  /** Daily goal badge on the chat list. The admin will set this in Settings (A6) later. */
  dailyGoal: Number(process.env.NEXT_PUBLIC_DAILY_GOAL ?? 20),

  /** Seconds before "Send again" is allowed on the code screen. */
  resendSeconds: 60,

  /** Login methods shown on the log-in screen. WhatsApp can be switched off until the Twilio sender is approved. */
  loginMethods: (process.env.NEXT_PUBLIC_LOGIN_METHODS ?? "whatsapp,email")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean) as ("whatsapp" | "email")[],

  /** Cloudflare Turnstile site key for the robot check (public). Empty = demo check box. */
  turnstileSiteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "",

  /** Names of the AI draft models, shown under the transcript box. The admin will set these in Settings later. */
  asrMainModel: process.env.NEXT_PUBLIC_ASR_MAIN_MODEL ?? "facebook/mms-1b-all + ful adapter",
  asrSecondModel: process.env.NEXT_PUBLIC_ASR_SECOND_MODEL ?? "salimdiallo (model B)",
};

export const isDemo = config.backend === "demo";

/** Longest recording allowed per kind of prompt, in seconds. */
export const MAX_SECONDS: Record<string, number> = {
  word: 15,
  sentence: 30,
  read: 30,
  picture: 90,
  story: 180,
  studio: 30,
  translate: 0,
};
