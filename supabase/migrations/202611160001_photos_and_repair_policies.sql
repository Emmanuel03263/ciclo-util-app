-- Ciclo Útil: storage de fotos y políticas corregidas.
-- Ejecutar en Supabase > SQL Editor > New query.

-- El bucket es público para mostrar fotos de objetos y donaciones en las tarjetas.
-- Solo usuarios autenticados pueden subir o borrar archivos dentro de su propia carpeta.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ciclo-util-images',
  'ciclo-util-images',
  true,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Ciclo images upload own folder" on storage.objects;
create policy "Ciclo images upload own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ciclo-util-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Ciclo images update own folder" on storage.objects;
create policy "Ciclo images update own folder"
on storage.objects for update to authenticated
using (
  bucket_id = 'ciclo-util-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'ciclo-util-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Ciclo images delete own folder" on storage.objects;
create policy "Ciclo images delete own folder"
on storage.objects for delete to authenticated
using (
  bucket_id = 'ciclo-util-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- Avoid a circular RLS dependency: objects used to inspect repair_requests,
-- while repair_requests also checks objects. This helper reads the request table
-- as its owner (postgres), bypassing that recursive policy evaluation.
create or replace function public.technician_can_view_object(target_object_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'technician'::public.app_role
  ) and exists (
    select 1
    from public.repair_requests r
    where r.object_id = target_object_id
      and (r.technician_id = (select auth.uid()) or r.technician_id is null)
  );
$$;
revoke all on function public.technician_can_view_object(uuid) from public;
grant execute on function public.technician_can_view_object(uuid) to authenticated;

drop policy if exists "object owner admin technician read" on public.objects;
create policy "object owner admin technician read"
on public.objects for select to authenticated
using (
  owner_id = (select auth.uid())
  or public.is_admin()
  or public.technician_can_view_object(objects.id)
);

-- A limited technician directory. Only approved public fields are returned.
create or replace function public.list_technicians()
returns table (id uuid, full_name text, phone text, avatar_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.phone, p.avatar_url
  from public.profiles p
  where p.role = 'technician'::public.app_role
  order by p.full_name;
$$;
revoke all on function public.list_technicians() from public;
grant execute on function public.list_technicians() to authenticated;

