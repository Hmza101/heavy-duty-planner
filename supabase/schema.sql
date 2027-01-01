-- Heavy Duty Planner: Supabase database.
--
-- Paste all of this into the Supabase SQL Editor and press Run.
-- Safe to run again: it never deletes records.
--
-- There is no address, key or password in this file, and there must never be one: the repo is public.
--
-- How the data is protected:
-- 1. Every row carries the id of the account it belongs to (user_id).
-- 2. Row Level Security makes the database check that id on every request.
-- 3. Signed-out visitors (Supabase calls them "anon") have no rights on any table.

begin;

-- ---------- tables ----------
-- The same records as the Google Sheet, plus profile. Sessions count up from 1 with no end, sets are 1 and 2.

create table if not exists public.profile (
  user_id          uuid primary key default auth.uid() references auth.users on delete cascade,
  name             text not null default '' check (length(name) <= 100),
  birth_date       date,
  height_cm        numeric,
  target_weight_kg numeric,
  has_photo        boolean not null default false, -- the picture itself is in the "profile" storage bucket
  updated_at       timestamptz not null
);

create table if not exists public.settings (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  setting    text not null check (setting in ('start_date', 'plan_start_date', 'split_start_date', 'check_in_date', 'protein_target_g')),
  value      text not null check (length(value) <= 100),
  updated_at timestamptz not null,
  primary key (user_id, setting)
);

create table if not exists public.sessions (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  session    integer not null check (session >= 1),
  week       integer,
  phase      integer,
  workout    text not null default '' check (length(workout) <= 100),
  done       boolean not null default false,
  done_on    date,
  note       text not null default '' check (length(note) <= 10000),
  updated_at timestamptz not null,
  primary key (user_id, session)
);

create table if not exists public.sets (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  session    integer not null check (session >= 1),
  exercise   text not null check (length(exercise) between 1 and 200),
  set_number integer not null check (set_number in (1, 2)),
  set_label  text not null default '' check (length(set_label) <= 100),
  weight_kg  numeric,
  reps       numeric,
  updated_at timestamptz not null,
  primary key (user_id, session, exercise, set_number)
);

create table if not exists public.food (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  id         text not null check (length(id) between 1 and 100),
  date       date not null,
  meal       text not null default '' check (length(meal) <= 100),
  name       text not null default '' check (length(name) <= 10000),
  kcal       numeric,
  protein_g  numeric,
  deleted    boolean not null default false, -- removing a food marks it; the row stays
  updated_at timestamptz not null,
  primary key (user_id, id)
);

create table if not exists public.recovery (
  user_id        uuid not null default auth.uid() references auth.users on delete cascade,
  date           date not null,
  sleep_hours    numeric,
  water_litres   numeric,
  soreness       numeric,
  body_weight_kg numeric,
  notes          text not null default '' check (length(notes) <= 10000),
  updated_at     timestamptz not null,
  primary key (user_id, date)
);

-- The answers to "going or skipping?" on each gym day, and the session they were about.
create table if not exists public.gym_days (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  date       date not null,
  session    integer not null check (session >= 1),
  choice     text not null check (choice in ('going', 'skipping')),
  updated_at timestamptz not null,
  primary key (user_id, date)
);

-- The food check-ins: how many real meals that day, whether I ate in the two hours before the workout,
-- and the session that was about. An answer not given is empty.
create table if not exists public.food_checks (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  date       date not null,
  meals      integer check (meals between 1 and 4),
  ate_before boolean,
  session    integer check (session >= 1),
  updated_at timestamptz not null,
  primary key (user_id, date)
);

-- ---------- rules changed since the tables were first made ----------
-- "create table if not exists" leaves an existing table as it is, so its rules are replaced here.
-- Records are not touched. The current plan has no end, so sessions have no highest number any more.

alter table public.settings drop constraint if exists settings_setting_check;
alter table public.settings add constraint settings_setting_check
  check (setting in ('start_date', 'plan_start_date', 'split_start_date', 'check_in_date', 'protein_target_g'));
alter table public.sessions drop constraint if exists sessions_session_check;
alter table public.sessions add constraint sessions_session_check check (session >= 1);
-- Warm-up week: true or false once the app has sent it, empty for sessions saved before the tag existed.
alter table public.sessions add column if not exists warm_up boolean;
-- How fresh I feel in the morning, 1 to 5. Empty: no answer, as on every day before this existed.
alter table public.recovery add column if not exists freshness integer check (freshness between 1 and 5);
alter table public.sets drop constraint if exists sets_session_check;
alter table public.sets add constraint sets_session_check check (session >= 1);

-- ---------- the newest change wins ----------
-- An older change never overwrites a newer one. It is skipped without an error.

create or replace function public.keep_newest() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.updated_at > new.updated_at then return null; end if;
  return new;
end $$;

-- ---------- who may do what ----------

do $$
declare t text;
begin
  foreach t in array array['profile', 'settings', 'sessions', 'sets', 'food', 'recovery', 'gym_days', 'food_checks'] loop
    execute format('create or replace trigger keep_newest before update on public.%I
      for each row execute function public.keep_newest()', t);

    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);

    execute format('drop policy if exists "Only your own rows" on public.%I', t);
    execute format('create policy "Only your own rows" on public.%I for all to authenticated
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- ---------- profile photo ----------
-- A private bucket. Each account can only use the folder named after its own id.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile', 'profile', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Only your own photo" on storage.objects;
create policy "Only your own photo" on storage.objects for all to authenticated
  using (bucket_id = 'profile' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'profile' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
