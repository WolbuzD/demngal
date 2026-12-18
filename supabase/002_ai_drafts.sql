-- Ɗemngal: AI draft columns (run once in Supabase → SQL Editor, after setup.sql).
-- The draft server (asr/modal_app.py) fills ai_draft / second_draft and sets
-- drafted_at, so each recording is processed only once. draft_error keeps the
-- reason if a file could not be read.
alter table public.recordings add column if not exists drafted_at timestamptz;
alter table public.recordings add column if not exists draft_error text;
create index if not exists recordings_to_draft_idx on public.recordings (created_at) where drafted_at is null;
