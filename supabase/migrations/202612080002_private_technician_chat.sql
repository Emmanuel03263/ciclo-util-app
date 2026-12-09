-- Chat privado entre un cliente y un tecnico aprobado.
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  technician_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_distinct_participants check (client_id <> technician_id),
  constraint conversations_one_pair unique (client_id, technician_id)
);

create table if not exists public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists conversations_client_updated_idx on public.conversations(client_id, updated_at desc);
create index if not exists conversations_technician_updated_idx on public.conversations(technician_id, updated_at desc);
create index if not exists conversation_messages_thread_idx on public.conversation_messages(conversation_id, created_at);

alter table public.conversations enable row level security;
alter table public.conversation_messages enable row level security;
grant select on public.conversations to authenticated;
grant select, insert on public.conversation_messages to authenticated;

drop policy if exists "chat participants read conversation" on public.conversations;
create policy "chat participants read conversation"
  on public.conversations for select to authenticated
  using (client_id = (select auth.uid()) or technician_id = (select auth.uid()));

drop policy if exists "chat participants read messages" on public.conversation_messages;
create policy "chat participants read messages"
  on public.conversation_messages for select to authenticated
  using (exists (
    select 1 from public.conversations c
    where c.id = conversation_id
      and (c.client_id = (select auth.uid()) or c.technician_id = (select auth.uid()))
  ));

drop policy if exists "participants send own messages" on public.conversation_messages;
create policy "participants send own messages"
  on public.conversation_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and char_length(trim(body)) between 1 and 2000
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.client_id = (select auth.uid()) or c.technician_id = (select auth.uid()))
    )
  );

-- El cliente inicia el chat desde el perfil de un tecnico publicado como aprobado.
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
  ) then raise exception 'Solo un cliente puede iniciar una conversacion con un tecnico.'; end if;
  if not exists (
    select 1
    from public.profiles p
    join public.technician_applications a on a.user_id = p.id
    where p.id = p_technician_id
      and p.role = 'technician'::public.app_role
      and a.status = 'aprobada'
  ) then raise exception 'El tecnico no tiene un perfil aprobado disponible.'; end if;

  insert into public.conversations(client_id, technician_id)
  values (actor, p_technician_id)
  on conflict (client_id, technician_id) do update set client_id = excluded.client_id
  returning id into result_id;
  return result_id;
end; $$;
revoke all on function public.start_technician_conversation(uuid) from public;
grant execute on function public.start_technician_conversation(uuid) to authenticated;

-- Devuelve solo conversaciones del usuario y el nombre publico de su interlocutor.
create or replace function public.list_my_conversations()
returns table (
  id uuid,
  client_id uuid,
  technician_id uuid,
  other_user_id uuid,
  other_name text,
  updated_at timestamptz,
  last_message text,
  last_message_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select c.id, c.client_id, c.technician_id,
    case when c.client_id = (select auth.uid()) then c.technician_id else c.client_id end,
    case when c.client_id = (select auth.uid()) then technician.full_name else client.full_name end,
    c.updated_at, coalesce(latest.body, ''), latest.created_at
  from public.conversations c
  join public.profiles client on client.id = c.client_id
  join public.profiles technician on technician.id = c.technician_id
  left join lateral (
    select m.body, m.created_at from public.conversation_messages m
    where m.conversation_id = c.id order by m.created_at desc limit 1
  ) latest on true
  where c.client_id = (select auth.uid()) or c.technician_id = (select auth.uid())
  order by coalesce(latest.created_at, c.updated_at) desc;
$$;
revoke all on function public.list_my_conversations() from public;
grant execute on function public.list_my_conversations() to authenticated;

-- Actualiza la lista y crea una notificacion para el participante que recibe el mensaje.
create or replace function public.on_conversation_message_created()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  recipient uuid;
  sender_name text;
begin
  update public.conversations c set updated_at = new.created_at
  where c.id = new.conversation_id;

  select case when c.client_id = new.sender_id then c.technician_id else c.client_id end
    into recipient
  from public.conversations c where c.id = new.conversation_id;
  select coalesce(p.full_name, 'Un participante') into sender_name
    from public.profiles p where p.id = new.sender_id;

  insert into public.notifications(user_id, title, body)
  values (recipient, 'Nuevo mensaje de ' || coalesce(sender_name, 'un participante'), 'Tienes un nuevo mensaje. Abre Chats para responder.');
  return new;
end; $$;

drop trigger if exists on_conversation_message_created on public.conversation_messages;
create trigger on_conversation_message_created
  after insert on public.conversation_messages
  for each row execute procedure public.on_conversation_message_created();

-- Habilita actualizaciones en tiempo real para los mensajes cuando la publicacion existe.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'conversation_messages'
    ) then
    execute 'alter publication supabase_realtime add table public.conversation_messages';
  end if;
end $$;

