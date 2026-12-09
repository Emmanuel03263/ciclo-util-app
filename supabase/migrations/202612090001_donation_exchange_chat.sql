-- Extiende el chat privado para coordinar donaciones aceptadas.
alter table public.conversations
  add column if not exists conversation_kind text not null default 'tecnico',
  add column if not exists donation_request_id uuid references public.donation_requests(id) on delete cascade;

alter table public.conversations drop constraint if exists conversations_one_pair;
alter table public.conversations drop constraint if exists conversations_kind_check;
alter table public.conversations add constraint conversations_kind_check
  check (
    (conversation_kind = 'tecnico' and donation_request_id is null)
    or (conversation_kind = 'donacion' and donation_request_id is not null)
  );

create unique index if not exists conversations_technician_pair_unique
  on public.conversations(client_id, technician_id)
  where donation_request_id is null;
create unique index if not exists conversations_donation_request_unique
  on public.conversations(donation_request_id)
  where donation_request_id is not null;

-- El campo technician_id se conserva como segundo participante para mantener
-- compatible la tabla; en conversaciones de donacion contiene al solicitante.
create or replace function public.start_technician_conversation(p_technician_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  result_id uuid;
begin
  if actor is null then raise exception 'Inicia sesion para abrir el chat.'; end if;
  if actor = p_technician_id then raise exception 'No puedes abrir un chat contigo mismo.'; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = actor and p.role = 'client'::public.app_role
  ) then raise exception 'Solo un cliente puede iniciar un chat con un tecnico.'; end if;
  if not exists (
    select 1
    from public.profiles p
    join public.technician_applications a on a.user_id = p.id
    where p.id = p_technician_id
      and p.role = 'technician'::public.app_role
      and a.status = 'aprobada'
  ) then raise exception 'El tecnico no tiene un perfil aprobado disponible.'; end if;

  insert into public.conversations(client_id, technician_id, conversation_kind)
  values (actor, p_technician_id, 'tecnico')
  on conflict (client_id, technician_id) where donation_request_id is null
  do nothing
  returning id into result_id;
  if result_id is null then
    select c.id into result_id from public.conversations c
    where c.client_id = actor and c.technician_id = p_technician_id and c.donation_request_id is null;
  end if;
  return result_id;
end; $$;
revoke all on function public.start_technician_conversation(uuid) from public;
grant execute on function public.start_technician_conversation(uuid) to authenticated;

create or replace function public.start_donation_conversation(p_donation_request_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  donor uuid;
  requester uuid;
  request_status text;
  result_id uuid;
begin
  if actor is null then raise exception 'Inicia sesion para coordinar la donacion.'; end if;
  select d.owner_id, r.requester_id, r.status
    into donor, requester, request_status
  from public.donation_requests r
  join public.donations d on d.id = r.donation_id
  where r.id = p_donation_request_id;

  if donor is null then raise exception 'No se encontro la solicitud de donacion.'; end if;
  if actor not in (donor, requester) then raise exception 'Solo quienes participan en la donacion pueden usar este chat.'; end if;
  if request_status not in ('aceptada', 'entregada') then raise exception 'El chat estara disponible cuando el propietario acepte la solicitud.'; end if;

  insert into public.conversations(client_id, technician_id, conversation_kind, donation_request_id)
  values (donor, requester, 'donacion', p_donation_request_id)
  on conflict (donation_request_id) where donation_request_id is not null
  do nothing
  returning id into result_id;
  if result_id is null then
    select c.id into result_id from public.conversations c
    where c.donation_request_id = p_donation_request_id;
  end if;
  return result_id;
end; $$;
revoke all on function public.start_donation_conversation(uuid) from public;
grant execute on function public.start_donation_conversation(uuid) to authenticated;

-- La bandeja muestra de qué donacion trata cada conversación, sin exponer otras.
drop function if exists public.list_my_conversations();
create function public.list_my_conversations()
returns table (
  id uuid,
  client_id uuid,
  technician_id uuid,
  other_user_id uuid,
  other_name text,
  updated_at timestamptz,
  last_message text,
  last_message_at timestamptz,
  conversation_kind text,
  context_title text
)
language sql stable security definer set search_path = '' as $$
  select c.id, c.client_id, c.technician_id,
    case when c.client_id = (select auth.uid()) then c.technician_id else c.client_id end,
    case when c.client_id = (select auth.uid()) then second_party.full_name else first_party.full_name end,
    c.updated_at, coalesce(latest.body, ''), latest.created_at,
    c.conversation_kind,
    case when c.conversation_kind = 'donacion' then 'Donación: ' || coalesce(d.title, 'Objeto') else 'Servicio técnico' end
  from public.conversations c
  join public.profiles first_party on first_party.id = c.client_id
  join public.profiles second_party on second_party.id = c.technician_id
  left join public.donation_requests dr on dr.id = c.donation_request_id
  left join public.donations d on d.id = dr.donation_id
  left join lateral (
    select m.body, m.created_at from public.conversation_messages m
    where m.conversation_id = c.id order by m.created_at desc limit 1
  ) latest on true
  where c.client_id = (select auth.uid()) or c.technician_id = (select auth.uid())
  order by coalesce(latest.created_at, c.updated_at) desc;
$$;
revoke all on function public.list_my_conversations() from public;
grant execute on function public.list_my_conversations() to authenticated;
