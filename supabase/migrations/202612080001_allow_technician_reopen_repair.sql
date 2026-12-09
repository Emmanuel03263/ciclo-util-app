-- Permite al tecnico reabrir un trabajo para corregirlo si se marco como
-- listo para entrega o completado antes de tiempo.
create or replace function public.set_repair_status(p_request_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.repair_requests%rowtype;
  actor uuid := (select auth.uid());
begin
  if actor is null then raise exception 'Inicia sesion.'; end if;
  if p_status not in ('solicitada','en revisión','presupuestada','aprobada','en reparación','lista para entrega','completada','cancelada') then
    raise exception 'Estado no valido.';
  end if;

  select * into r from public.repair_requests where id = p_request_id for update;
  if not found then raise exception 'No se encontro la reparacion.'; end if;

  if public.is_admin() then
    null;
  elsif actor = r.owner_id then
    if p_status <> 'cancelada' or r.status not in ('solicitada','en revisión','presupuestada') then
      raise exception 'El cliente solo puede cancelar una solicitud abierta.';
    end if;
  elsif public.is_technician()
    and (r.technician_id = actor or (r.technician_id is null and r.status = 'solicitada' and p_status = 'en revisión')) then
    if p_status = 'en revisión' and r.technician_id is null then
      update public.repair_requests set technician_id = actor where id = p_request_id;
    elsif not (
      (r.status = 'en revisión' and p_status = 'presupuestada') or
      (r.status = 'aprobada' and p_status = 'en reparación') or
      (r.status = 'en reparación' and p_status = 'lista para entrega') or
      (r.status = 'lista para entrega' and p_status = 'completada') or
      (r.status in ('lista para entrega','completada') and p_status = 'en reparación') or
      (r.status = p_status)
    ) then
      raise exception 'Transicion de estado no permitida para el tecnico.';
    end if;
  else
    raise exception 'No tienes permiso para actualizar esta reparacion.';
  end if;

  update public.repair_requests set status = p_status, updated_at = now() where id = p_request_id;
  insert into public.notifications(user_id,title,body)
  values (r.owner_id,'Actualizacion de reparacion','El estado de tu reparacion cambio a: ' || p_status || '.');
end; $$;

revoke all on function public.set_repair_status(uuid, text) from public;
grant execute on function public.set_repair_status(uuid, text) to authenticated;
