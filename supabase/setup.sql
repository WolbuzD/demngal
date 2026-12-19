-- =====================================================================
-- Ɗemngal Pular: database setup (run ONCE in Supabase → SQL Editor)
--
-- Makes: tables, storage buckets, security rules (RLS) and the small
-- server functions the app calls. Safe to read top to bottom; each part
-- says what it is for. Run seed.sql after this one for starter prompts.
--
-- Privacy rules built in here:
--  * Phone numbers and emails live ONLY in Supabase Auth (auth.users).
--    No table below stores them, so they can never be exported.
--  * The dataset uses the hidden speaker id (spk_xxxxxxxx), never a name.
--  * Deleting an account removes the login and the nickname; recordings
--    stay under the spk_ id (the consent text says so).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------

-- Admins (Thierno). Added by hand, see README.
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- One row per contributor. user_id is cleared when the account is deleted.
create table if not exists public.speakers (
  speaker_id text primary key default ('spk_' || substr(md5(gen_random_uuid()::text), 1, 8)),
  user_id uuid unique references auth.users (id) on delete set null,
  nickname text,
  country_live text not null default '',
  country_grew text not null default '',
  gender text not null default 'no_say' check (gender in ('woman', 'man', 'no_say')),
  age_range text not null default '25-34' check (age_range in ('18-24', '25-34', '35-44', '45-54', '55+')),
  reads text not null default 'other' check (reads in ('pular', 'other', 'none')),
  ui_lang text not null default 'fr' check (ui_lang in ('fr', 'en')),
  roles text[] not null default '{}',
  trusted boolean not null default false,
  split text not null default 'train' check (split in ('train', 'dev', 'test')),
  consent_at timestamptz,
  studio_consent_at timestamptz,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint roles_ok check (roles <@ array['expert', 'studio']::text[]),
  constraint nickname_len check (nickname is null or char_length(nickname) between 2 and 24)
);
create unique index if not exists speakers_nickname_unique on public.speakers (lower(nickname)) where nickname is not null;

-- Prompts shown in the chats. Editing a used prompt makes a new version (id-v2).
create table if not exists public.prompts (
  id text primary key,
  kind text not null check (kind in ('word', 'sentence', 'picture', 'story', 'read', 'studio')),
  audience text not null default 'everyone' check (audience in ('everyone', 'experts', 'studio')),
  en text not null default '',
  fr text not null default '',
  pular text,
  scene text,
  topic text not null default 'everyday',
  active boolean not null default true,
  replaced_by text references public.prompts (id),
  audio_en text,               -- public URL of the read-aloud MP3
  audio_fr text,
  audio_en_state text not null default 'missing' check (audio_en_state in ('missing', 'tts', 'human')),
  audio_fr_state text not null default 'missing' check (audio_fr_state in ('missing', 'tts', 'human')),
  created_at timestamptz not null default now()
);

-- Which prompts a speaker already answered / skipped / reported.
create table if not exists public.prompt_done (
  speaker_id text not null references public.speakers (speaker_id) on delete cascade,
  chat text not null check (chat in ('main', 'experts', 'studio')),
  prompt_id text not null references public.prompts (id) on delete cascade,
  how text not null check (how in ('answered', 'skipped', 'reported')),
  reason text,
  at timestamptz not null default now(),
  primary key (speaker_id, chat, prompt_id)
);

-- Recordings (main chat + Studio). Prompt text is copied in at upload time.
create table if not exists public.recordings (
  id text primary key,
  speaker_id text not null references public.speakers (speaker_id),
  prompt_id text not null references public.prompts (id),
  prompt_kind text not null default '',
  prompt_en text not null default '',
  prompt_fr text not null default '',
  prompt_pular text,
  shown_lang text not null default 'fr' check (shown_lang in ('fr', 'en')),
  chat text not null check (chat in ('main', 'studio')),
  duration_s real not null check (duration_s > 0 and duration_s <= 200),
  mime text not null,
  quality text not null default 'ok' check (quality in ('ok', 'quiet', 'loud')),
  audio_path text not null,
  created_at timestamptz not null default now(),
  -- review
  status text not null default 'pending' check (status in ('pending', 'approved', 'speech_only', 'bin', 'archived')),
  reason text,
  ai_draft jsonb not null default '{"text": "", "unsure": [], "model": ""}',
  second_draft jsonb not null default '{"text": "", "unsure": [], "model": ""}',
  expert_speaker_id text references public.speakers (speaker_id),
  expert_text text,
  expert_meaning text check (expert_meaning in ('yes', 'partly', 'no')),
  expert_cant_tell boolean,
  expert_model text,
  expert_at timestamptz,
  transcript text,
  meaning_check text check (meaning_check in ('yes', 'partly', 'no')),
  verified_by text check (verified_by in ('admin', 'trusted_expert')),
  model_used text,
  changed_share real,
  send_to_studio boolean not null default false,
  delete_at timestamptz,
  drafted_at timestamptz,   -- set by the AI draft server (asr/)
  draft_error text
);
create index if not exists recordings_status_idx on public.recordings (status, created_at);
create index if not exists recordings_speaker_idx on public.recordings (speaker_id);

-- Experts' Pular translations of "Sentence/Story to translate" prompts.
create table if not exists public.translations (
  id uuid primary key default gen_random_uuid(),
  prompt_id text not null references public.prompts (id),
  speaker_id text not null references public.speakers (speaker_id),
  pular text not null check (char_length(pular) between 1 and 4000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

-- App settings (one row).
create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'
);
insert into public.app_settings (id, data) values (1, jsonb_build_object(
  'asrMainModel', 'facebook/mms-1b-all + ful adapter',
  'asrSecondModel', 'salimdiallo (model B)',
  'dailyGoal', 20,
  'inviteText', '',
  'splitFrozen', false,
  'spotCheckShare', 0.15
)) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 2. Helper functions (run with owner rights, so RLS can use them)
-- ---------------------------------------------------------------------

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.my_speaker_id() returns text
language sql stable security definer set search_path = public as $$
  select speaker_id from public.speakers where user_id = auth.uid();
$$;

create or replace function public.has_role(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.speakers where user_id = auth.uid() and r = any (roles));
$$;

-- Make my speaker row on first use (speaker id + split chosen here, not by the phone).
create or replace function public.ensure_my_speaker() returns public.speakers
language plpgsql security definer set search_path = public as $$
declare
  me public.speakers;
  frozen boolean;
  r real;
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  select * into me from public.speakers where user_id = auth.uid();
  if found then return me; end if;
  select coalesce((data ->> 'splitFrozen')::boolean, false) into frozen from public.app_settings where id = 1;
  r := random();
  insert into public.speakers (user_id, split)
  values (auth.uid(), case when frozen or r < 0.8 then 'train' when r < 0.9 then 'dev' else 'test' end)
  returning * into me;
  return me;
end $$;

create or replace function public.nickname_free(n text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from public.speakers
    where lower(nickname) = lower(trim(n)) and user_id is distinct from auth.uid()
  );
$$;

-- Copy the prompt text into a new recording, and check Studio rights.
create or replace function public.recordings_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.prompts;
begin
  select * into p from public.prompts where id = new.prompt_id;
  if not found then raise exception 'unknown_prompt'; end if;
  new.prompt_kind := p.kind;
  new.prompt_en := p.en;
  new.prompt_fr := p.fr;
  new.prompt_pular := p.pular;
  if new.chat = 'studio' and not exists (
    select 1 from public.speakers s
    where s.speaker_id = new.speaker_id and 'studio' = any (s.roles) and s.studio_consent_at is not null
  ) then
    raise exception 'studio_not_allowed';
  end if;
  return new;
end $$;
drop trigger if exists recordings_before_insert on public.recordings;
create trigger recordings_before_insert before insert on public.recordings
for each row execute function public.recordings_before_insert();

-- Experts: next recording to transcribe (not their own, not already checked).
create or replace function public.next_transcribe_task(skip_ids text[] default '{}')
returns table (
  id text, duration_s real, prompt_kind text, prompt_text text,
  ai_draft jsonb, second_draft jsonb, audio_path text
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role('expert') then raise exception 'not_expert'; end if;
  return query
    select r.id, r.duration_s, r.prompt_kind,
           case when r.shown_lang = 'en' then r.prompt_en else r.prompt_fr end,
           r.ai_draft, r.second_draft, r.audio_path
    from public.recordings r
    where r.chat = 'main' and r.status = 'pending' and r.expert_text is null
      and r.speaker_id is distinct from public.my_speaker_id()
      and not (r.id = any (skip_ids))
    order by r.created_at
    limit 1;
end $$;

-- Experts: save a transcript. Trusted experts skip the admin, except a spot-check share.
create or replace function public.submit_transcript(
  rec_id text, txt text, model text default null, meaning text default null, cant_tell boolean default false
) returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.speakers;
  share real;
  kind text;
begin
  select * into me from public.speakers where user_id = auth.uid();
  if not found or not ('expert' = any (me.roles)) then raise exception 'not_expert'; end if;
  select coalesce((data ->> 'spotCheckShare')::real, 0.15) into share from public.app_settings where id = 1;
  select prompt_kind into kind from public.recordings where id = rec_id;

  update public.recordings set
    expert_speaker_id = me.speaker_id,
    expert_text = left(txt, 4000),
    expert_meaning = case when kind in ('word', 'sentence') then meaning else null end,
    expert_cant_tell = coalesce(cant_tell, false),
    expert_model = model,
    expert_at = now()
  where id = rec_id and status = 'pending' and expert_text is null and chat = 'main'
    and speaker_id <> me.speaker_id;

  -- trusted expert, not picked for the spot check: approve now
  if me.trusted and not coalesce(cant_tell, false) and trim(coalesce(txt, '')) <> '' and random() >= share then
    update public.recordings set
      status = case when expert_meaning = 'no' then 'speech_only' else 'approved' end,
      reason = case when expert_meaning = 'no' then 'mismatch' else null end,
      transcript = expert_text,
      meaning_check = expert_meaning,
      verified_by = 'trusted_expert',
      model_used = coalesce(expert_model, ai_draft ->> 'model')
    where id = rec_id and expert_speaker_id = me.speaker_id and status = 'pending';
  end if;
end $$;

-- Admin: change roles / trusted / split of a speaker.
create or replace function public.admin_update_speaker(
  sid text, new_roles text[] default null, new_trusted boolean default null, new_split text default null
) returns public.speakers
language plpgsql security definer set search_path = public as $$
declare s public.speakers;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.speakers set
    roles = coalesce(new_roles, roles),
    split = coalesce(new_split, split),
    trusted = case
      when not ('expert' = any (coalesce(new_roles, roles))) then false
      else coalesce(new_trusted, trusted) end
  where speaker_id = sid
  returning * into s;
  return s;
end $$;

-- Account deletion: called by the server route with the secret key, right
-- before the login itself is deleted. Removes the nickname; keeps the
-- anonymous recordings under the spk_ id.
create or replace function public.anonymise_speaker(uid uuid) returns void
language sql security definer set search_path = public as $$
  update public.speakers
  set nickname = null, user_id = null, deleted_at = now(), roles = '{}', trusted = false
  where user_id = uid;
$$;
revoke all on function public.anonymise_speaker(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Who can do what (Row Level Security)
-- ---------------------------------------------------------------------

alter table public.admins enable row level security;
alter table public.speakers enable row level security;
alter table public.prompts enable row level security;
alter table public.prompt_done enable row level security;
alter table public.recordings enable row level security;
alter table public.translations enable row level security;
alter table public.app_settings enable row level security;

-- Nobody logged out reads anything.
revoke all on all tables in schema public from anon;

-- admins: only admins see the list
drop policy if exists admins_read on public.admins;
create policy admins_read on public.admins for select to authenticated using (public.is_admin());

-- speakers: I read and edit my own profile fields; admins read all.
revoke insert, update, delete on public.speakers from authenticated;
grant select on public.speakers to authenticated;
grant update (nickname, country_live, country_grew, gender, age_range, reads, ui_lang, consent_at, studio_consent_at)
  on public.speakers to authenticated;
drop policy if exists speakers_read on public.speakers;
create policy speakers_read on public.speakers for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists speakers_update_own on public.speakers;
create policy speakers_update_own on public.speakers for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- prompts: everyone logged in reads active prompts; admins manage them.
grant select, insert, update on public.prompts to authenticated;
drop policy if exists prompts_read on public.prompts;
create policy prompts_read on public.prompts for select to authenticated using (active or public.is_admin());
drop policy if exists prompts_admin_insert on public.prompts;
create policy prompts_admin_insert on public.prompts for insert to authenticated with check (public.is_admin());
drop policy if exists prompts_admin_update on public.prompts;
create policy prompts_admin_update on public.prompts for update to authenticated using (public.is_admin()) with check (public.is_admin());
grant delete on public.prompts to authenticated;
drop policy if exists prompts_admin_delete on public.prompts;
create policy prompts_admin_delete on public.prompts for delete to authenticated using (public.is_admin());

-- prompt_done: my own list.
grant select, insert, update on public.prompt_done to authenticated;
drop policy if exists done_own on public.prompt_done;
create policy done_own on public.prompt_done for all to authenticated
  using (speaker_id = public.my_speaker_id()) with check (speaker_id = public.my_speaker_id());

-- recordings: I add and see my own (and may delete them); admins see and review all.
revoke insert, update on public.recordings from authenticated;
grant select, delete on public.recordings to authenticated;
grant insert (id, speaker_id, prompt_id, shown_lang, chat, duration_s, mime, quality, audio_path, created_at)
  on public.recordings to authenticated;
grant update on public.recordings to authenticated; -- rows limited to admins below
drop policy if exists rec_read on public.recordings;
create policy rec_read on public.recordings for select to authenticated
  using (speaker_id = public.my_speaker_id() or public.is_admin());
drop policy if exists rec_insert_own on public.recordings;
create policy rec_insert_own on public.recordings for insert to authenticated
  with check (speaker_id = public.my_speaker_id() and split_part(audio_path, '/', 1) = public.my_speaker_id());
drop policy if exists rec_admin_update on public.recordings;
create policy rec_admin_update on public.recordings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists rec_delete on public.recordings;
create policy rec_delete on public.recordings for delete to authenticated
  using (speaker_id = public.my_speaker_id() or public.is_admin());

-- translations: experts add their own; admins read and review.
grant select, insert, update on public.translations to authenticated;
drop policy if exists tr_read on public.translations;
create policy tr_read on public.translations for select to authenticated
  using (speaker_id = public.my_speaker_id() or public.is_admin());
drop policy if exists tr_insert on public.translations;
create policy tr_insert on public.translations for insert to authenticated
  with check (speaker_id = public.my_speaker_id() and public.has_role('expert') and status = 'pending');
drop policy if exists tr_admin_update on public.translations;
create policy tr_admin_update on public.translations for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- settings: everyone logged in reads; admins change.
grant select, update on public.app_settings to authenticated;
drop policy if exists settings_read on public.app_settings;
create policy settings_read on public.app_settings for select to authenticated using (true);
drop policy if exists settings_admin on public.app_settings;
create policy settings_admin on public.app_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- functions the app may call
revoke execute on function public.ensure_my_speaker() from public, anon;
grant execute on function public.ensure_my_speaker() to authenticated;
revoke execute on function public.nickname_free(text) from public, anon;
grant execute on function public.nickname_free(text) to authenticated;
revoke execute on function public.next_transcribe_task(text[]) from public, anon;
grant execute on function public.next_transcribe_task(text[]) to authenticated;
revoke execute on function public.submit_transcript(text, text, text, text, boolean) from public, anon;
grant execute on function public.submit_transcript(text, text, text, text, boolean) to authenticated;
revoke execute on function public.admin_update_speaker(text, text[], boolean, text) from public, anon;
grant execute on function public.admin_update_speaker(text, text[], boolean, text) to authenticated;
grant execute on function public.anonymise_speaker(uuid) to service_role;

-- ---------------------------------------------------------------------
-- 4. Audio storage
--    recordings/   private. Path: <speaker_id>/<recording_id>.<ext>
--    prompt-audio/ public read (the Listen button MP3s), admins upload.
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recordings', 'recordings', false, 20971520,
        array['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/wav', 'audio/aac', 'audio/x-m4a'])
on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('prompt-audio', 'prompt-audio', true, 5242880, array['audio/mpeg', 'audio/mp4', 'audio/webm', 'audio/wav'])
on conflict (id) do nothing;

drop policy if exists rec_audio_insert on storage.objects;
create policy rec_audio_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'recordings' and (storage.foldername(name))[1] = public.my_speaker_id());
drop policy if exists rec_audio_update on storage.objects;
create policy rec_audio_update on storage.objects for update to authenticated
  using (bucket_id = 'recordings' and (storage.foldername(name))[1] = public.my_speaker_id());
drop policy if exists rec_audio_read on storage.objects;
create policy rec_audio_read on storage.objects for select to authenticated
  using (bucket_id = 'recordings' and (
    (storage.foldername(name))[1] = public.my_speaker_id() or public.is_admin() or public.has_role('expert')));
drop policy if exists rec_audio_delete on storage.objects;
create policy rec_audio_delete on storage.objects for delete to authenticated
  using (bucket_id = 'recordings' and ((storage.foldername(name))[1] = public.my_speaker_id() or public.is_admin()));

drop policy if exists prompt_audio_admin on storage.objects;
create policy prompt_audio_admin on storage.objects for all to authenticated
  using (bucket_id = 'prompt-audio' and public.is_admin())
  with check (bucket_id = 'prompt-audio' and public.is_admin());

-- ---------------------------------------------------------------------
-- 5. Server key (service_role): used only by our servers (AI drafts on
--    Modal, account deletion). Newer Supabase projects don't grant it
--    table rights automatically.
-- ---------------------------------------------------------------------
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
