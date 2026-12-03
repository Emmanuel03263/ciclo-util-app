-- Ciclo Util: aprobacion de tecnicos, transiciones seguras y notificaciones.
-- Ejecutar una vez en Supabase > SQL Editor, despues de las migraciones anteriores.

create table if not exists public.technician_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  bio text not null check (char_length(bio) between 10 and 800),
  specialties text[] not null check (cardinality(specialties) between 1 and 8),
  service_area text not null check (char_length(service_area) between 2 and 120),
  phone text not null check (char_length(phone) between 7 and 30),
  status text not null default 'pendiente' check (status in ('pendiente','aprobada','rechazada')),
  review_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.technician_applications add column if not exists applicant_name text not null default '';

alter table public.technician_applications enable row level security;
grant select on public.technician_applications to authenticated;
grant select on public.notifications to authenticated;
grant select, insert on public.reviews to authenticated;
drop policy if exists "technician application visible to applicant and admin" on public.technician_applications;
create policy "technician application visible to applicant and admin"
  on public.technician_applications for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create or replace function public.submit_technician_application(
  p_bio text, p_specialties text[], p_service_area text, p_phone text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare result_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'Inicia sesion para solicitar el rol tecnico.'; end if;
  if public.is_admin() or public.is_technician() then raise exception 'Esta cuenta ya tiene un rol de equipo.'; end if;
  insert into public.technician_applications(user_id,bio,specialties,service_area,phone,status,review_note,reviewed_by,reviewed_at,updated_at,applicant_name)
  values ((select auth.uid()), trim(p_bio), p_specialties, trim(p_service_area), trim(p_phone), 'pendiente', null, null, null, now(),
    (select coalesce(full_name,'') from public.profiles where id = (select auth.uid())))
  on conflict (user_id) do update set
    bio = excluded.bio, specialties = excluded.specialties, service_area = excluded.service_area,
    phone = excluded.phone, applicant_name = excluded.applicant_name, status = 'pendiente', review_note = null, reviewed_by = null,
    reviewed_at = null, updated_at = now()
  where public.technician_applications.status <> 'aprobada'
  returning id into result_id;
  if result_id is null then raise exception 'La solicitud ya fue aprobada.'; end if;
  return result_id;
end; $$;
revoke all on function public.submit_technician_application(text,text[],text,text) from public;
grant execute on function public.submit_technician_application(text,text[],text,text) to authenticated;

create or replace function public.review_technician_application(p_application_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare app public.technician_applications%rowtype;
begin
  if not public.is_admin() then raise exception 'Solo administracion puede revisar solicitudes.'; end if;
  select * into app from public.technician_applications where id = p_application_id for update;
  if not found then raise exception 'No se encontro la solicitud.'; end if;
  if app.status <> 'pendiente' then raise exception 'La solicitud ya fue revisada.'; end if;
  update public.technician_applications set status = case when p_approve then 'aprobada' else 'rechazada' end,
    review_note = nullif(trim(coalesce(p_note,'')),''), reviewed_by = (select auth.uid()), reviewed_at = now(), updated_at = now()
  where id = p_application_id;
  if p_approve then
    update public.profiles set role = 'technician'::public.app_role, phone = app.phone, updated_at = now() where id = app.user_id;
  end if;
  insert into public.notifications(user_id,title,body)
  values (app.user_id, case when p_approve then 'Solicitud tecnica aprobada' else 'Solicitud tecnica revisada' end,
    case when p_approve then 'Tu cuenta ya puede acceder al panel de tecnico.' else coalesce(nullif(trim(p_note),''),'Puedes corregir tu solicitud desde Mi perfil y volver a enviarla.') end);
end; $$;
revoke all on function public.review_technician_application(uuid,boolean,text) from public;
grant execute on function public.review_technician_application(uuid,boolean,text) to authenticated;

drop function if exists public.list_technicians();
create function public.list_technicians()
returns table (id uuid, full_name text, phone text, avatar_url text, bio text, specialties text[], service_area text, average_rating numeric, review_count bigint)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.phone, p.avatar_url, a.bio, a.specialties, a.service_area,
    coalesce(round(avg(rv.rating)::numeric,1),0), count(rv.id)
  from public.profiles p
  join public.technician_applications a on a.user_id = p.id and a.status = 'aprobada'
  left join public.reviews rv on rv.technician_id = p.id
  where p.role = 'technician'::public.app_role
  group by p.id, p.full_name, p.phone, p.avatar_url, a.bio, a.specialties, a.service_area
  order by p.full_name;
$$;
revoke all on function public.list_technicians() from public;
grant execute on function public.list_technicians() to authenticated;

-- Solo la RPC puede aceptar una cotizacion: actualiza presupuesto, alternativas y reparacion en una transaccion.
drop policy if exists "quote parties update" on public.quotes;
create or replace function public.accept_repair_quote(p_quote_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare q public.quotes%rowtype; r public.repair_requests%rowtype;
begin
  if (select auth.uid()) is null then raise exception 'Inicia sesion.'; end if;
  select * into q from public.quotes where id = p_quote_id for update;
  if not found then raise exception 'No se encontro el presupuesto.'; end if;
  select * into r from public.repair_requests where id = q.request_id for update;
  if not found or r.owner_id <> (select auth.uid()) then raise exception 'Solo el propietario puede elegir un presupuesto.'; end if;
  if r.status not in ('solicitada','en revisión','presupuestada') or q.status <> 'enviada' then raise exception 'Este presupuesto ya no se puede aceptar.'; end if;
  update public.quotes set status = case when id = q.id then 'aceptada' else 'rechazada' end where request_id = q.request_id;
  update public.repair_requests set technician_id = q.technician_id, status = 'aprobada', updated_at = now() where id = q.request_id;
  insert into public.notifications(user_id,title,body) values (q.technician_id,'Presupuesto aceptado','El cliente acepto tu presupuesto. Revisa la solicitud asignada.');
end; $$;
revoke all on function public.accept_repair_quote(uuid) from public;
grant execute on function public.accept_repair_quote(uuid) to authenticated;

-- Los clientes solo pueden cancelar sus solicitudes. El tecnico asignado actualiza el progreso; admin puede corregirlo.
drop policy if exists "repair participants update" on public.repair_requests;
create or replace function public.set_repair_status(p_request_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.repair_requests%rowtype; actor uuid := (select auth.uid());
begin
  if actor is null then raise exception 'Inicia sesion.'; end if;
  if p_status not in ('solicitada','en revisión','presupuestada','aprobada','en reparación','lista para entrega','completada','cancelada') then raise exception 'Estado no valido.'; end if;
  select * into r from public.repair_requests where id = p_request_id for update;
  if not found then raise exception 'No se encontro la reparacion.'; end if;
  if public.is_admin() then
    null;
  elsif actor = r.owner_id then
    if p_status <> 'cancelada' or r.status not in ('solicitada','en revisión','presupuestada') then raise exception 'El cliente solo puede cancelar una solicitud abierta.'; end if;
  elsif public.is_technician() and (r.technician_id = actor or (r.technician_id is null and r.status = 'solicitada' and p_status = 'en revisión')) then
    if p_status = 'en revisión' and r.technician_id is null then
      update public.repair_requests set technician_id = actor where id = p_request_id;
    elsif not ((r.status = 'en revisión' and p_status = 'presupuestada') or
               (r.status = 'aprobada' and p_status = 'en reparación') or
               (r.status = 'en reparación' and p_status = 'lista para entrega') or
               (r.status = 'lista para entrega' and p_status = 'completada') or
               (r.status = p_status)) then
      raise exception 'Transicion de estado no permitida para el tecnico.';
    end if;
  else
    raise exception 'No tienes permiso para actualizar esta reparacion.';
  end if;
  update public.repair_requests set status = p_status, updated_at = now() where id = p_request_id;
  insert into public.notifications(user_id,title,body)
  values (r.owner_id,'Actualizacion de reparacion','El estado de tu reparacion cambio a: ' || p_status || '.');
end; $$;
revoke all on function public.set_repair_status(uuid,text) from public;
grant execute on function public.set_repair_status(uuid,text) to authenticated;

-- Notificaciones persistentes para las acciones principales.
create or replace function public.notify_repair_quote()
returns trigger language plpgsql security definer set search_path = '' as $$
declare owner_user uuid;
begin
  select owner_id into owner_user from public.repair_requests where id = new.request_id;
  update public.repair_requests set status = 'presupuestada', updated_at = now()
    where id = new.request_id and status in ('solicitada','en revisión');
  if owner_user is not null then insert into public.notifications(user_id,title,body) values(owner_user,'Nuevo presupuesto recibido','Un tecnico envio un presupuesto para tu solicitud.'); end if;
  return new;
end; $$;
drop trigger if exists notify_on_quote_created on public.quotes;
create trigger notify_on_quote_created after insert on public.quotes for each row execute procedure public.notify_repair_quote();

create or replace function public.notify_donation_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare owner_user uuid;
begin
  select owner_id into owner_user from public.donations where id = new.donation_id;
  if owner_user is not null then insert into public.notifications(user_id,title,body) values(owner_user,'Nueva solicitud de donacion','Alguien solicito uno de tus objetos publicados.'); end if;
  return new;
end; $$;
drop trigger if exists notify_on_donation_request on public.donation_requests;
create trigger notify_on_donation_request after insert on public.donation_requests for each row execute procedure public.notify_donation_request();

create or replace function public.notify_donation_request_decision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    insert into public.notifications(user_id,title,body) values(new.requester_id,'Solicitud de donacion actualizada','Tu solicitud fue ' || new.status || '.');
  end if;
  return new;
end; $$;
drop trigger if exists notify_on_donation_decision on public.donation_requests;
create trigger notify_on_donation_decision after update of status on public.donation_requests for each row execute procedure public.notify_donation_request_decision();

create or replace function public.sync_donation_acceptance()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'aceptada' and old.status is distinct from new.status then
    update public.donations set status = 'solicitada', updated_at = now() where id = new.donation_id and status = 'disponible';
  elsif new.status = 'entregada' and old.status is distinct from new.status then
    update public.donations set status = 'entregada', updated_at = now() where id = new.donation_id;
  end if;
  return new;
end; $$;
drop trigger if exists sync_accepted_donation_request on public.donation_requests;
create trigger sync_accepted_donation_request after update of status on public.donation_requests for each row execute procedure public.sync_donation_acceptance();

create or replace function public.validate_donation_request_transition()
returns trigger language plpgsql set search_path = '' as $$
declare donation_owner uuid;
begin
  if new.donation_id is distinct from old.donation_id or new.requester_id is distinct from old.requester_id then
    raise exception 'No se puede cambiar el objeto ni el solicitante de una solicitud.';
  end if;
  if public.is_admin() then return new; end if;
  select owner_id into donation_owner from public.donations where id = old.donation_id;
  if donation_owner is distinct from (select auth.uid()) then raise exception 'Solo el propietario puede responder a la solicitud.'; end if;
  if not ((old.status = 'pendiente' and new.status in ('aceptada','rechazada')) or
          (old.status = 'aceptada' and new.status = 'entregada') or old.status = new.status) then
    raise exception 'Cambio de estado no permitido.';
  end if;
  return new;
end; $$;
drop trigger if exists validate_donation_request_transition on public.donation_requests;
create trigger validate_donation_request_transition before update on public.donation_requests for each row execute procedure public.validate_donation_request_transition();

create or replace function public.mark_notification_read(p_notification_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.notifications set read_at = now() where id = p_notification_id and user_id = (select auth.uid());
  if not found then raise exception 'No se encontro una notificacion tuya.'; end if;
end; $$;
revoke all on function public.mark_notification_read(uuid) from public;
grant execute on function public.mark_notification_read(uuid) to authenticated;

-- Mantener reviews solo de reparaciones completadas y no permitir cambios despues de publicarla.
drop policy if exists "review read authenticated" on public.reviews;
create policy "review read authenticated" on public.reviews for select to authenticated using (true);
drop policy if exists "client review completed repair" on public.reviews;
create policy "client review completed repair" on public.reviews for insert to authenticated
  with check (reviewer_id = (select auth.uid()) and exists(
    select 1 from public.repair_requests r where r.id = request_id and r.owner_id = (select auth.uid())
      and r.technician_id = technician_id and r.status = 'completada'));
drop policy if exists "review owner update" on public.reviews;
drop policy if exists "review owner delete" on public.reviews;

create index if not exists technician_applications_status_idx on public.technician_applications(status, created_at desc);
create index if not exists notifications_user_unread_idx on public.notifications(user_id, created_at desc) where read_at is null;

-- Evitar que borrar un articulo elimine en cascada el historial de reparaciones.
create or replace function public.prevent_object_delete_with_history()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.repair_requests r where r.object_id = old.id) then
    raise exception 'No se puede eliminar un objeto que ya tiene solicitudes de reparacion; conserva el historial.';
  end if;
  return old;
end; $$;
drop trigger if exists protect_object_repair_history on public.objects;
create trigger protect_object_repair_history before delete on public.objects for each row execute procedure public.prevent_object_delete_with_history();

create or replace function public.prevent_donation_delete_with_history()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.donation_requests r where r.donation_id = old.id) then
    raise exception 'No se puede eliminar una publicacion con solicitudes; conserva el historial de donacion.';
  end if;
  return old;
end; $$;
drop trigger if exists protect_donation_request_history on public.donations;
create trigger protect_donation_request_history before delete on public.donations for each row execute procedure public.prevent_donation_delete_with_history();
