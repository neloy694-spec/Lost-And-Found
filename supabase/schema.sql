-- ============================================================
-- Lost & Found  -  run this ONCE in Supabase: SQL Editor -> New query -> paste -> Run
-- Creates: profiles, reports, report_private, claims, photo storage + all security rules
-- ============================================================

-- ---------- Users (profile row is created automatically on sign up) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null,
  role text not null default 'user' check (role in ('user','admin')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', ''), lower(new.email));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- ---------- Reports (public part) ----------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('lost','found')),
  name text not null,
  category text not null,
  description text not null default '',
  location text not null default '',
  date date,
  photo text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected','resolved')),
  admin_note text not null default '',
  reject_reason text check (reject_reason in ('less_info','fake_info')),
  created_at timestamptz not null default now()
);

-- Private contact details live in their own table so the public can never read them
create table if not exists public.report_private (
  report_id uuid primary key references public.reports(id) on delete cascade,
  contact text not null default ''
);

-- ---------- Claims ----------
create table if not exists public.claims (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  report_id uuid not null references public.reports(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  explanation text not null,
  proof_files text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending','approved','rejected','collected')),
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  unique (report_id, user_id)
);

-- ---------- Security rules (Row Level Security) ----------
alter table public.profiles       enable row level security;
alter table public.reports        enable row level security;
alter table public.report_private enable row level security;
alter table public.claims         enable row level security;

-- profiles: see yourself; admin sees everyone. Nobody can change a role from the website.
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

-- reports
drop policy if exists "reports read" on public.reports;
create policy "reports read" on public.reports for select to anon, authenticated
  using (
    status = 'approved'
    or user_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.claims c where c.report_id = reports.id and c.user_id = auth.uid())
  );

drop policy if exists "reports insert own pending" on public.reports;
create policy "reports insert own pending" on public.reports for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and admin_note = '' and reject_reason is null);

drop policy if exists "reports delete own pending" on public.reports;
create policy "reports delete own pending" on public.reports for delete to authenticated
  using (user_id = auth.uid() and status = 'pending');

drop policy if exists "reports admin all" on public.reports;
create policy "reports admin all" on public.reports for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- report_private: only the owner and the admin
drop policy if exists "private read" on public.report_private;
create policy "private read" on public.report_private for select to authenticated
  using (public.is_admin() or exists (select 1 from public.reports r where r.id = report_id and r.user_id = auth.uid()));

drop policy if exists "private insert own" on public.report_private;
create policy "private insert own" on public.report_private for insert to authenticated
  with check (exists (select 1 from public.reports r where r.id = report_id and r.user_id = auth.uid()));

drop policy if exists "private admin all" on public.report_private;
create policy "private admin all" on public.report_private for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- claims
drop policy if exists "claims read" on public.claims;
create policy "claims read" on public.claims for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "claims insert own" on public.claims;
create policy "claims insert own" on public.claims for insert to authenticated
  with check (
    user_id = auth.uid() and status = 'pending'
    and exists (select 1 from public.reports r where r.id = report_id and r.status = 'approved' and r.type = 'found' and r.user_id <> auth.uid())
  );

drop policy if exists "claims admin all" on public.claims;
create policy "claims admin all" on public.claims for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- Table permissions for the website keys ----------
grant usage on schema public to anon, authenticated;
grant select on public.reports to anon, authenticated;
grant insert, update, delete on public.reports to authenticated;
grant select, insert, update, delete on public.profiles, public.report_private, public.claims to authenticated;
revoke insert, update, delete on public.profiles from authenticated;

-- ---------- Photo storage ----------
insert into storage.buckets (id, name, public)
values ('report-photos', 'report-photos', true)
on conflict (id) do nothing;

drop policy if exists "photos upload own folder" on storage.objects;
create policy "photos upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'report-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "photos delete own or admin" on storage.objects;
create policy "photos delete own or admin" on storage.objects for delete to authenticated
  using (bucket_id = 'report-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- ============================================================
-- STEP 2 (after the admin has created an account on the website):
-- replace the email below with the admin's email and run just this line.
--
--   update public.profiles set role = 'admin' where email = 'ADMIN_EMAIL_HERE';
-- ============================================================
