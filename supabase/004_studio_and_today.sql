-- 004: "Send to Studio" + the Today counter for Expert work.
-- Run once in Supabase → SQL Editor (safe to run again).

-- 1. A Studio prompt made from an approved recording remembers which one.
alter table public.prompts
  add column if not exists from_recording text references public.recordings (id) on delete set null;
create unique index if not exists prompts_from_recording on public.prompts (from_recording) where from_recording is not null;

-- 2. How many Expert tasks I finished since a time (the phone sends its own midnight).
--    Experts can't read other people's recordings, so this counts on the server.
create or replace function public.my_expert_done_since(since timestamptz)
returns integer
language sql stable security definer set search_path = public
as $$
  select
    (select count(*) from public.recordings where expert_speaker_id = public.my_speaker_id() and expert_at >= since)::int
  + (select count(*) from public.translations where speaker_id = public.my_speaker_id() and created_at >= since)::int;
$$;
revoke execute on function public.my_expert_done_since(timestamptz) from public, anon;
grant execute on function public.my_expert_done_since(timestamptz) to authenticated, service_role;

-- 3. Admins may delete a Studio line nobody has read yet (un-starred in Review).
grant delete on public.prompts to authenticated;
drop policy if exists prompts_admin_delete on public.prompts;
create policy prompts_admin_delete on public.prompts for delete to authenticated using (public.is_admin());
