-- Checks that the database keeps strangers out. Run in the SQL Editor after schema.sql.
-- It makes two pretend accounts, tries to break in, then undoes everything it did.
-- Your own records are not touched. It should end with "All checks passed".

begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'test-a@example.invalid'),
  ('00000000-0000-4000-8000-00000000000b', 'test-b@example.invalid');

-- Signed in as A: save one record of each kind and a photo.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
insert into public.profile (name, updated_at) values ('A', '2026-01-02T10:00:00.000Z');
insert into public.settings (setting, value, updated_at) values ('protein_target_g', '150', '2026-01-02T10:00:00.000Z');
insert into public.sessions (session, updated_at) values (1, '2026-01-02T10:00:00.000Z');
insert into public.sets (session, exercise, set_number, updated_at) values (1, 'Leg Press', 1, '2026-01-02T10:00:00.000Z');
insert into public.food (id, date, kcal, updated_at) values ('test', '2026-01-02', 100, '2026-01-02T10:00:00.000Z');
insert into public.recovery (date, updated_at) values ('2026-01-02', '2026-01-02T10:00:00.000Z');
insert into public.gym_days (date, session, choice, updated_at) values ('2026-01-02', 73, 'skipping', '2026-01-02T10:00:00.000Z');
insert into public.food_checks (date, meals, ate_before, session, updated_at) values ('2026-01-02', 3, true, 73, '2026-01-02T10:00:00.000Z');
insert into storage.objects (bucket_id, name) values ('profile', '00000000-0000-4000-8000-00000000000a/photo.jpg');

do $$
declare t text; n integer; refused boolean;
begin
  foreach t in array array['profile', 'settings', 'sessions', 'sets', 'food', 'recovery', 'gym_days', 'food_checks'] loop
    execute format('select count(*) from public.%I', t) into n;
    if n <> 1 then raise exception 'FAILED: A should see 1 row of its own in %, saw %', t, n; end if;
  end loop;

  update public.food set kcal = 1, updated_at = '2026-01-01T10:00:00.000Z' where id = 'test';
  if (select kcal from public.food where id = 'test') <> 100 then raise exception 'FAILED: an older change overwrote a newer one'; end if;
  update public.food set kcal = 200, updated_at = '2026-01-03T10:00:00.000Z' where id = 'test';
  if (select kcal from public.food where id = 'test') <> 200 then raise exception 'FAILED: a newer change was not saved'; end if;

  -- The current plan: its two dates are saved, and its sessions go past 72 with no end.
  insert into public.settings (setting, value, updated_at) values
    ('split_start_date', '2027-01-04', now()), ('check_in_date', '2027-02-01', now());
  insert into public.sessions (session, workout, updated_at) values (73, 'Chest and back', now()), (500, 'Legs and abs', now());
  insert into public.sets (session, exercise, set_number, updated_at) values (73, 'Deadlift', 2, now()), (500, 'Leg Press', 2, now());
  if (select warm_up from public.sessions where session = 1) is not null then raise exception 'FAILED: an old session should have no warm-up week tag yet'; end if;
  update public.sessions set warm_up = true, updated_at = now() where session = 1;
  if (select warm_up from public.sessions where session = 1) is not true then raise exception 'FAILED: the warm-up week tag was not saved'; end if;
  refused := false;
  begin
    insert into public.sessions (session, updated_at) values (0, now());
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'FAILED: a session numbered 0 was saved'; end if;
  refused := false;
  begin
    insert into public.gym_days (date, session, choice, updated_at) values ('2026-01-05', 73, 'maybe', now());
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'FAILED: an answer other than going or skipping was saved'; end if;
  insert into public.food_checks (date, updated_at) values ('2026-01-05', now()); -- a cleared day has no answers
  refused := false;
  begin
    insert into public.food_checks (date, meals, updated_at) values ('2026-01-06', 5, now());
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'FAILED: a day with 5 meals was saved'; end if;
  if (select freshness from public.recovery where date = '2026-01-02') is not null then raise exception 'FAILED: a day without an answer should have no freshness'; end if;
  insert into public.recovery (date, sleep_hours, freshness, updated_at) values ('2026-01-05', 7.5, 4, now());
  refused := false;
  begin
    insert into public.recovery (date, freshness, updated_at) values ('2026-01-06', 6, now());
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'FAILED: a freshness of 6 was saved'; end if;
end $$;

-- Signed in as B: A's records must be invisible and unchangeable.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
do $$
declare t text; n integer; refused boolean;
begin
  foreach t in array array['profile', 'settings', 'sessions', 'sets', 'food', 'recovery', 'gym_days', 'food_checks'] loop
    execute format('select count(*) from public.%I', t) into n;
    if n <> 0 then raise exception 'FAILED: B can read %', t; end if;
    execute format('update public.%I set updated_at = now()', t);
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAILED: B can change %', t; end if;
    execute format('delete from public.%I', t);
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAILED: B can delete from %', t; end if;
  end loop;

  refused := false;
  begin
    insert into public.food (user_id, id, date, updated_at)
      values ('00000000-0000-4000-8000-00000000000a', 'planted', '2026-01-02', now());
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'FAILED: B can add records to A''s account'; end if;

  if exists (select 1 from storage.objects where bucket_id = 'profile') then raise exception 'FAILED: B can see A''s photo'; end if;
  refused := false;
  begin
    insert into storage.objects (bucket_id, name) values ('profile', '00000000-0000-4000-8000-00000000000a/planted.jpg');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'FAILED: B can add a photo to A''s folder'; end if;
end $$;

-- Signed out: every table must refuse.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
declare t text; refused boolean;
begin
  foreach t in array array['profile', 'settings', 'sessions', 'sets', 'food', 'recovery', 'gym_days', 'food_checks'] loop
    refused := false;
    begin
      execute format('select 1 from public.%I', t);
    exception when insufficient_privilege then refused := true;
    end;
    if not refused then raise exception 'FAILED: a signed-out visitor can read %', t; end if;
  end loop;
  if exists (select 1 from storage.objects where bucket_id = 'profile') then raise exception 'FAILED: a signed-out visitor can see the photo'; end if;
end $$;

reset role;
rollback;
select 'All checks passed' as result;
