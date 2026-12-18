# AI drafts (ASR) on Modal

`modal_app.py` checks Supabase every 10 minutes. When new main-chat
recordings are waiting, it starts a T4 GPU, writes two drafts on each
recording, and shuts down a minute later:

| Column | Model | Shown as |
| --- | --- | --- |
| `ai_draft` | `facebook/mms-1b-all` + `ful` adapter (model A, 16.3% WER in our test) | the main draft |
| `second_draft` | `SalimDiallo/mms-1b-pular-asr` (model B) | "Try other model" |

Words the model is unsure about (average letter confidence < 0.70) get the
wavy underline. Drafts are never "verified": only an Expert or the admin
makes a text verified.

## One-time setup (Thierno)

1. **Supabase → SQL Editor**: run [`../supabase/002_ai_drafts.sql`](../supabase/002_ai_drafts.sql)
   (adds `drafted_at` and `draft_error` to recordings), then
   [`../supabase/003_service_role_grants.sql`](../supabase/003_service_role_grants.sql)
   (lets the server key read and write our tables; newer Supabase projects need it).
2. **Modal → Secrets → Create new secret → Custom**, name it
   `demngal-supabase`, with two keys:
   - `SUPABASE_URL`: the Supabase project URL
   - `SUPABASE_SECRET_KEY`: the `sb_secret_…` key
3. **Modal → Settings → API Tokens → New token**. Copy the token id and
   secret straight into **GitHub → repo → Settings → Secrets and variables →
   Actions → New repository secret**: `MODAL_TOKEN_ID` and `MODAL_TOKEN_SECRET`.
4. **GitHub → Actions → "Deploy AI drafts" → Run workflow**. Green tick =
   deployed. Later changes to `asr/` on main deploy by themselves.

## Cost

Only the GPU minutes count. The 10-minute check runs on a tiny CPU and
costs almost nothing. The first batch after a pause includes a cold
start: about a minute to load both models. Watch usage in Modal → Usage.
The Starter plan includes $30 of free compute each month.

## Swap in our own model later

Change `MODELS` in `modal_app.py` (e.g. our fine-tuned model as
`ai_draft`, model A as `second_draft`) and merge. The Action redeploys.
