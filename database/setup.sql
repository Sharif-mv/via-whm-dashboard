-- VIA Wildlife Hazard Management database: Supabase setup
-- Already applied to the live project. Kept here so the database can be rebuilt.
-- Run it in Supabase > SQL Editor. Running it again is safe: it never deletes records.
--
-- New people: add them in Supabase > Authentication > Users > Add user (tick "Auto Confirm User").
-- They start as 'pending' and see nothing until an administrator gives them access in the app.
-- First administrator (run once, after adding your own login):
--   update public.staff set role = 'admin' where email = 'you@example.com';

-- ---------- who can use the database ----------
create table if not exists public.staff (
  user_id uuid primary key references auth.users on delete cascade,
  email text,
  full_name text,
  role text not null default 'pending' check (role in ('pending','viewer','officer','admin')),
  created_at timestamptz not null default now()
);

create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as
$$ select role from public.staff where user_id = auth.uid() $$;

create or replace function public.add_staff_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.staff (user_id, email, full_name)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data->>'full_name', new.email), 120))
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists whm_new_user on auth.users;
create trigger whm_new_user after insert on auth.users
  for each row execute function public.add_staff_row();

insert into public.staff (user_id, email, full_name)
select id, email, coalesce(raw_user_meta_data->>'full_name', email) from auth.users
on conflict (user_id) do nothing;

-- ---------- records ----------
create table if not exists public.species (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  local_name text, scientific_name text,
  body_mass numeric check (body_mass >= 0),
  rshb numeric check (rshb >= 0),
  length text, wingspan text, weight text,
  sort int, on_form boolean not null default true
);

-- entries: [{"sp":"Crow","z":{"RWY":2,"GS":18},"rshb":5,"bm":0.62,"flock":true}]
create table if not exists public.counts (
  id uuid primary key default gen_random_uuid(),
  date date not null check (date between '2020-01-01' and '2030-12-31'), time time, observer text not null,
  rain_24h boolean, wind_direction text, wind_speed numeric, temperature numeric, weather text,
  remarks text, entries jsonb not null default '[]' check (jsonb_typeof(entries) = 'array')
);

-- lines: [{"area":"GZ","sp":"Crow","ok":true,"culled":0,"note":""}]
create table if not exists public.dispersals (
  id uuid primary key default gen_random_uuid(),
  form_no int, date date not null check (date between '2020-01-01' and '2030-12-31'), start_time time, end_time time,
  actions jsonb not null default '[]', officers jsonb not null default '[]', mndf text,
  remarks text, lines jsonb not null default '[]' check (jsonb_typeof(lines) = 'array')
);

create table if not exists public.hazards (
  id uuid primary key default gen_random_uuid(),
  date date not null check (date between '2020-01-01' and '2030-12-31'), time time, location text not null, species text, number int,
  control_method text, remarks text
);

create table if not exists public.strikes (
  id uuid primary key default gen_random_uuid(),
  strike_no int, date date not null check (date between '2020-01-01' and '2030-12-31'), time time,
  operator text, call_sign text, aircraft_type text, registration text,
  species text, size text, number_struck int, number_seen int,
  runway text, phase text, parts_struck int, parts_damaged int, effect text, sky text,
  pilot_warned boolean, status text, reported_by text, narrative text, remarks text,
  notifier_name text, notifier_date date, notifier_contact text,
  entered_by text, entered_date date
);

create table if not exists public.watch_reports (
  id uuid primary key default gen_random_uuid(),
  report_no text, date date not null check (date between '2020-01-01' and '2030-12-31'), review_date date, time time,
  condition text not null check (condition in ('LOW','MODERATE','SEVERE','ALERT')),
  bird_number int, birds text, location text,
  strategies boolean, notam boolean,
  prepared_by text, designation text, department text, mobile text, phone text, fax text, email text,
  remarks text
);

create table if not exists public.change_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  who text, action text, table_name text, row_id text, old_row jsonb
);

-- ---------- stamps, change log, access rules ----------
create or replace function public.stamp_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n text := (select full_name from public.staff where user_id = auth.uid());
begin
  if tg_op = 'INSERT' then
    new.created_at := now(); new.created_by := n;
  else
    new.created_at := old.created_at; new.created_by := old.created_by;
  end if;
  new.updated_at := now(); new.updated_by := n;
  return new;
end $$;

create or replace function public.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.change_log (who, action, table_name, row_id, old_row)
  values ((select full_name from public.staff where user_id = auth.uid()), tg_op, tg_table_name,
          coalesce(to_jsonb(old)->>'id', to_jsonb(old)->>'user_id'), to_jsonb(old));
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['species','counts','dispersals','hazards','strikes','watch_reports'] loop
    execute format('alter table public.%I add column if not exists created_at timestamptz, add column if not exists created_by text, add column if not exists updated_at timestamptz, add column if not exists updated_by text', t);
    execute format('drop trigger if exists whm_stamp on public.%I', t);
    execute format('create trigger whm_stamp before insert or update on public.%I for each row execute function public.stamp_row()', t);
    execute format('drop trigger if exists whm_log on public.%I', t);
    execute format('create trigger whm_log after update or delete on public.%I for each row execute function public.log_change()', t);
  end loop;
  drop trigger if exists whm_log on public.staff;
  create trigger whm_log after update or delete on public.staff for each row execute function public.log_change();

  foreach t in array array['staff','species','counts','dispersals','hazards','strikes','watch_reports','change_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists whm_read on public.%I', t);
    execute format('drop policy if exists whm_add on public.%I', t);
    execute format('drop policy if exists whm_edit on public.%I', t);
    execute format('drop policy if exists whm_delete on public.%I', t);
  end loop;

  foreach t in array array['counts','dispersals','hazards','strikes','watch_reports'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy whm_read on public.%I for select to authenticated using ((select public.my_role()) in (''viewer'',''officer'',''admin''))', t);
    execute format('create policy whm_add on public.%I for insert to authenticated with check ((select public.my_role()) in (''officer'',''admin''))', t);
    execute format('create policy whm_edit on public.%I for update to authenticated using ((select public.my_role()) in (''officer'',''admin'')) with check ((select public.my_role()) in (''officer'',''admin''))', t);
    execute format('create policy whm_delete on public.%I for delete to authenticated using ((select public.my_role()) = ''admin'')', t);
  end loop;

  foreach t in array array['species'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy whm_read on public.%I for select to authenticated using ((select public.my_role()) in (''viewer'',''officer'',''admin''))', t);
    execute format('create policy whm_add on public.%I for insert to authenticated with check ((select public.my_role()) = ''admin'')', t);
    execute format('create policy whm_edit on public.%I for update to authenticated using ((select public.my_role()) = ''admin'') with check ((select public.my_role()) = ''admin'')', t);
    execute format('create policy whm_delete on public.%I for delete to authenticated using ((select public.my_role()) = ''admin'')', t);
  end loop;
end $$;

grant select on public.staff, public.change_log to authenticated;
grant update (role, full_name) on public.staff to authenticated;
create policy whm_read on public.staff for select to authenticated
  using (user_id = (select auth.uid()) or (select public.my_role()) = 'admin');
create policy whm_edit on public.staff for update to authenticated
  using ((select public.my_role()) = 'admin' and user_id <> (select auth.uid()))
  with check ((select public.my_role()) = 'admin');
create policy whm_read on public.change_log for select to authenticated
  using ((select public.my_role()) = 'admin');

revoke all on function public.my_role(), public.add_staff_row(), public.stamp_row(), public.log_change() from public, anon, authenticated;
grant execute on function public.my_role() to authenticated;

-- ---------- one row per species per count, for queries and Power BI ----------
create or replace view public.count_rows with (security_invoker = true) as
select r.*, r.zone_score * coalesce(r.rshb, 0) * coalesce(r.body_mass, 0) as ssbr,
       case when r.zones > 0 then r.zone_score * coalesce(r.rshb, 0) * coalesce(r.body_mass, 0) / r.zones else 0 end as average_zone_risk
from (
  select c.id as count_id, c.date, c.time, c.observer, e->>'sp' as species,
         (e->>'rshb')::numeric as rshb, (e->>'bm')::numeric as body_mass,
         coalesce((e->'z'->>'RWY')::int,0) as rwy, coalesce((e->'z'->>'IF')::int,0) as inflight,
         coalesce((e->'z'->>'TXY')::int,0) as txy, coalesce((e->'z'->>'GS')::int,0) as gs,
         coalesce((e->'z'->>'PA')::int,0) as pa, coalesce((e->'z'->>'PZ')::int,0) as pz,
         coalesce((e->'z'->>'LS')::int,0) as ls1,
         coalesce((e->'z'->>'RWY')::int,0)*7 + coalesce((e->'z'->>'IF')::int,0)*6 + coalesce((e->'z'->>'TXY')::int,0)*5
         + coalesce((e->'z'->>'GS')::int,0)*4 + coalesce((e->'z'->>'PA')::int,0)*3 + coalesce((e->'z'->>'PZ')::int,0)*2
         + coalesce((e->'z'->>'LS')::int,0) as zone_score,
         (select count(*) from jsonb_each_text(e->'z') x where x.value::int > 0) as zones
  from public.counts c cross join lateral jsonb_array_elements(c.entries) e
) r;
revoke all on public.count_rows from anon, authenticated;
grant select on public.count_rows to authenticated;

-- ---------- reference species, from the 2024 master workbook ----------
insert into public.species (name, local_name, scientific_name, body_mass, rshb, length, wingspan, weight, sort, on_form) values
  ('Black-headed Heron', 'Noo Maakanaa', 'Ardea melanocephala', 1.65, 10, '92-96', null, '710-1650', 1, true),
  ('Cattle Egret', 'Iruvaihudhu', 'Bubulcus ibis', 0.33, 5, '46-56', '88-96', '360', 2, true),
  ('Crow', 'Kaalhu', 'Corvus splendens', 0.62, 5, '40-43', '76-85', '320-415', 3, true),
  ('Marsh Sandpiper', 'Furedhdhe Ilolhi', 'Tringa stagnatilis', 0.13, 1.5, null, null, null, 4, true),
  ('Common Myna', 'Myna', 'Acridotheres tristis', 0.00005, 1.5, '23 to 26 cm', '12 to 14.2 cm', '82 to 143 g', 5, true),
  ('Cat', null, null, null, null, null, null, null, 6, true),
  ('Pigeon', null, null, null, 5, null, null, null, 7, true),
  ('Red-throated Pipit', 'Mushi Fenfoah Dhooni', 'Anthus cervinus', 0.0197, 1, '14.5 - 15 cm', '17.0 - 18.3 cm', '23 -26 g', 8, true),
  ('Sandpiper', null, null, null, 1.5, null, null, null, 9, true),
  ('Maldivian Little Heron', 'Dhivehi Raabondhi', 'Butorides striata', 0.235, 1.5, '35-48 cm', '52 to 60 cm', '150-260 g', 10, true),
  ('Black-naped Tern', null, null, null, 1, null, null, null, 11, true),
  ('Whimbrel', 'Bulhithunbi', 'Numenius phaeopus', 0.055, 1, '37–47', '75–90', '270–493', 12, true),
  ('Pincher', null, null, null, 1, null, null, null, 13, true),
  ('Ruddy Turnstone', 'Rathafai', 'Arenaria interpres', 0.09, 1, '22–24 cm', '50–57 cm', '85-150 g', 14, true),
  ('Grey Plover', 'Alaka', 'Pluvialis squatarola', 0.18, 1.5, '26–30', '71–83', '190–280', 15, true),
  ('Kentish Plover', 'Kiru Bondana', 'Charadrius alexandrinus', 0.044, 1.5, '15-17·5 cm', '42-45 cm', '32-56 g', 16, true),
  ('Glossy Ibis', 'Kalhu Bulhithunbi', 'Plegadis falcinellis', 0.8, 1, null, null, '431.2', 17, true),
  ('Golden Plover', 'Bileymaa Dhushin', 'Pluvialis fulva', 0.194, 2.5, '23 to 26', '35–41', '97-152', 18, true),
  ('White-neck Tern', null, null, null, 1, null, null, null, 19, true),
  ('Lesser-crested Tern', 'Ainmathee Gaadhooni', 'Sterna bengalensis', 0.35, 1, null, null, null, 20, true),
  ('Rosy Starling', null, null, null, 1.5, null, null, null, 21, true),
  ('Lesser Sand Plover', null, null, null, 1.5, null, null, null, 22, true),
  ('Palm Warbler', null, null, null, 1, null, null, null, 23, true),
  ('Eagle', null, null, null, 1, null, null, null, 24, true),
  ('Kestrel', null, null, null, 1, null, null, null, 25, true),
  ('Tree Pipit', null, null, null, 1, null, null, null, 26, true),
  ('Collared Pratincole', null, null, null, 1, null, null, null, 27, true),
  ('Great White Egret', 'Lagnaa', 'Ardea alba', null, 1, '80 to 104', '131 to 170', '700 to 1,500', 28, true),
  ('Bat', null, null, null, null, null, null, null, 29, true),
  ('White-breasted Waterhen', null, null, null, null, null, null, null, 30, true),
  ('Purple Heron', null, null, null, null, null, null, null, 31, true),
  ('Jack Snipe', null, null, null, null, null, null, null, 32, true),
  ('Common Ringed Plover', null, null, null, null, null, null, null, 33, true),
  ('Black-winged Stilt', 'Theyravaa Ilolhi', 'Himantopus himantopus', 0.208, null, '38 cm', '75 cm', '180 g', 34, false),
  ('Roseate Tern', 'Valla', 'Sterna dougallii', 0.128, null, '33-36', '67-76', '90–140', 35, false),
  ('Asian Koel', 'Dhivehi Koveli', 'Eudynamys Scolopacea', 0.24, null, null, null, null, 36, false),
  ('Grey Heron', 'Noo Maakanaa', 'Ardea cinerea', 1.36, null, '84–102', '155–195', '1002–2008', 37, false)
on conflict (name) do nothing;
