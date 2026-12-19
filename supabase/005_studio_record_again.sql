-- 005: Studio "record it again".
-- Run once in Supabase → SQL Editor (safe to run again).
-- When the admin rejects a Studio line as noisy or misread, the app removes that
-- line from the speaker's "done" list so it comes back in their Studio chat.
grant delete on public.prompt_done to authenticated;
drop policy if exists done_admin_delete on public.prompt_done;
create policy done_admin_delete on public.prompt_done for delete to authenticated using (public.is_admin());
-- (Postgres only deletes rows the admin can also read, so admins may read the list too.)
drop policy if exists done_admin_read on public.prompt_done;
create policy done_admin_read on public.prompt_done for select to authenticated using (public.is_admin());
