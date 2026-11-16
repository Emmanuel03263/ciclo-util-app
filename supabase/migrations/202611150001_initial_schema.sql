-- Ciclo Útil: esquema inicial para Supabase (Postgres + Auth + Storage).
-- Pega este archivo en Supabase > SQL Editor > New query y ejecútalo.
create extension if not exists pgcrypto;

do $$ begin
  create type public.app_role as enum ('client', 'technician', 'admin');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  role public.app_role not null default 'client',
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.create_profile_for_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, full_name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), coalesce(new.email, ''), 'client')
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile after insert on auth.users
for each row execute procedure public.create_profile_for_auth_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'::public.app_role);
$$;
create or replace function public.is_technician()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'technician'::public.app_role);
$$;

create table if not exists public.objects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  category text not null,
  description text not null check (char_length(description) between 3 and 1000),
  condition text not null default 'Dañado',
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.repair_requests (
  id uuid primary key default gen_random_uuid(),
  object_id uuid not null references public.objects(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  technician_id uuid references public.profiles(id) on delete set null,
  status text not null default 'solicitada' check(status in ('solicitada','en revisión','presupuestada','aprobada','en reparación','lista para entrega','completada','cancelada')),
  details text not null check (char_length(details) between 3 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.repair_requests(id) on delete cascade,
  technician_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(12,2) not null check(amount > 0),
  message text not null check (char_length(message) between 2 and 1000),
  status text not null default 'enviada' check(status in ('enviada','aceptada','rechazada')),
  created_at timestamptz not null default now(),
  unique(request_id, technician_id)
);

create table if not exists public.donations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 100),
  category text not null,
  description text not null check (char_length(description) between 3 and 1000),
  condition text not null,
  status text not null default 'disponible' check(status in ('disponible','solicitada','entregada','retirada')),
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.donation_requests (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references public.donations(id) on delete cascade,
  requester_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pendiente' check(status in ('pendiente','aceptada','rechazada','entregada')),
  message text,
  created_at timestamptz not null default now(),
  unique(donation_id, requester_id)
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.repair_requests(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  technician_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check(rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique(request_id, reviewer_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.objects enable row level security;
alter table public.repair_requests enable row level security;
alter table public.quotes enable row level security;
alter table public.donations enable row level security;
alter table public.donation_requests enable row level security;
alter table public.reviews enable row level security;
alter table public.notifications enable row level security;

-- Profiles are private to their owner and administrators. Public contact fields need a separate opt-in directory.
drop policy if exists "profiles read authenticated" on public.profiles;
create policy "profiles read authenticated" on public.profiles for select to authenticated using (id = (select auth.uid()) or public.is_admin());
drop policy if exists "profile owner update safe fields" on public.profiles;
create policy "profile owner update safe fields" on public.profiles for update to authenticated using (id = (select auth.uid()) or public.is_admin()) with check (id = (select auth.uid()) or public.is_admin());
drop policy if exists "profile role immutable by user" on public.profiles;
create or replace function public.prevent_profile_role_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.role is distinct from old.role and current_user not in ('postgres','service_role') and not public.is_admin() then raise exception 'Only an administrator can change a role'; end if;
  return new;
end; $$;
drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role before update on public.profiles for each row execute procedure public.prevent_profile_role_change();

drop policy if exists "object owner admin technician read" on public.objects;
create policy "object owner admin technician read" on public.objects for select to authenticated using (owner_id = (select auth.uid()) or public.is_admin() or (public.is_technician() and exists(select 1 from public.repair_requests r where r.object_id = objects.id and (r.technician_id = (select auth.uid()) or r.technician_id is null))));
drop policy if exists "object owner create" on public.objects;
create policy "object owner create" on public.objects for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists "object owner admin update" on public.objects;
create policy "object owner admin update" on public.objects for update to authenticated using (owner_id = (select auth.uid()) or public.is_admin()) with check (owner_id = (select auth.uid()) or public.is_admin());
drop policy if exists "object owner admin delete" on public.objects;
create policy "object owner admin delete" on public.objects for delete to authenticated using (owner_id = (select auth.uid()) or public.is_admin());

drop policy if exists "repair participants read" on public.repair_requests;
create policy "repair participants read" on public.repair_requests for select to authenticated using (owner_id = (select auth.uid()) or technician_id = (select auth.uid()) or public.is_admin() or (public.is_technician() and technician_id is null));
drop policy if exists "client create own repair" on public.repair_requests;
create policy "client create own repair" on public.repair_requests for insert to authenticated with check (owner_id = (select auth.uid()) and exists(select 1 from public.objects o where o.id = object_id and o.owner_id = (select auth.uid())));
drop policy if exists "repair participants update" on public.repair_requests;
create policy "repair participants update" on public.repair_requests for update to authenticated using (owner_id = (select auth.uid()) or technician_id = (select auth.uid()) or (public.is_technician() and technician_id is null) or public.is_admin()) with check (owner_id = (select auth.uid()) or technician_id = (select auth.uid()) or public.is_admin());
drop policy if exists "repair owner admin delete" on public.repair_requests;
create policy "repair owner admin delete" on public.repair_requests for delete to authenticated using (owner_id = (select auth.uid()) or public.is_admin());

drop policy if exists "quote parties read" on public.quotes;
create policy "quote parties read" on public.quotes for select to authenticated using (technician_id = (select auth.uid()) or public.is_admin() or exists(select 1 from public.repair_requests r where r.id = request_id and r.owner_id = (select auth.uid())));
drop policy if exists "technician create quote" on public.quotes;
create policy "technician create quote" on public.quotes for insert to authenticated with check (technician_id = (select auth.uid()) and public.is_technician() and exists(select 1 from public.repair_requests r where r.id = request_id and (r.technician_id is null or r.technician_id = (select auth.uid())) and r.status not in ('completada','cancelada')));
drop policy if exists "quote parties update" on public.quotes;
create policy "quote parties update" on public.quotes for update to authenticated using (technician_id = (select auth.uid()) or public.is_admin() or exists(select 1 from public.repair_requests r where r.id = request_id and r.owner_id = (select auth.uid()))) with check (technician_id = (select auth.uid()) or public.is_admin() or exists(select 1 from public.repair_requests r where r.id = request_id and r.owner_id = (select auth.uid())));

drop policy if exists "donations read authenticated" on public.donations;
create policy "donations read authenticated" on public.donations for select to authenticated using (true);
drop policy if exists "donation owner create" on public.donations;
create policy "donation owner create" on public.donations for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists "donation owner admin update" on public.donations;
create policy "donation owner admin update" on public.donations for update to authenticated using (owner_id = (select auth.uid()) or public.is_admin()) with check (owner_id = (select auth.uid()) or public.is_admin());
drop policy if exists "donation owner admin delete" on public.donations;
create policy "donation owner admin delete" on public.donations for delete to authenticated using (owner_id = (select auth.uid()) or public.is_admin());

drop policy if exists "donation requests parties read" on public.donation_requests;
create policy "donation requests parties read" on public.donation_requests for select to authenticated using (requester_id = (select auth.uid()) or public.is_admin() or exists(select 1 from public.donations d where d.id = donation_id and d.owner_id = (select auth.uid())));
drop policy if exists "requester create donation request" on public.donation_requests;
create policy "requester create donation request" on public.donation_requests for insert to authenticated with check (requester_id = (select auth.uid()) and exists(select 1 from public.donations d where d.id = donation_id and d.owner_id <> (select auth.uid()) and d.status = 'disponible'));
drop policy if exists "donation owner manage requests" on public.donation_requests;
create policy "donation owner manage requests" on public.donation_requests for update to authenticated using (public.is_admin() or exists(select 1 from public.donations d where d.id = donation_id and d.owner_id = (select auth.uid()))) with check (public.is_admin() or exists(select 1 from public.donations d where d.id = donation_id and d.owner_id = (select auth.uid())));

drop policy if exists "review read authenticated" on public.reviews;
create policy "review read authenticated" on public.reviews for select to authenticated using (true);
drop policy if exists "client review completed repair" on public.reviews;
create policy "client review completed repair" on public.reviews for insert to authenticated with check (reviewer_id = (select auth.uid()) and exists(select 1 from public.repair_requests r where r.id = request_id and r.owner_id = (select auth.uid()) and r.technician_id = technician_id and r.status = 'completada'));
drop policy if exists "notifications own read" on public.notifications;
create policy "notifications own read" on public.notifications for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists "notifications own update" on public.notifications;
create policy "notifications own update" on public.notifications for update to authenticated using (user_id = (select auth.uid()) or public.is_admin()) with check (user_id = (select auth.uid()) or public.is_admin());

create index if not exists objects_owner_idx on public.objects(owner_id);
create index if not exists repair_owner_status_idx on public.repair_requests(owner_id, status);
create index if not exists repair_technician_idx on public.repair_requests(technician_id, status);
create index if not exists quotes_request_idx on public.quotes(request_id);
create index if not exists donations_status_created_idx on public.donations(status, created_at desc);

-- Images are optional for this first advance. Create a private bucket if photo uploads are added.
