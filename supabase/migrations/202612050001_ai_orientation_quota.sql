-- Ciclo Util: cuota diaria por usuario para analisis con IA.
-- Ejecutar una vez despues de las migraciones anteriores.

create table if not exists public.ai_orientation_daily_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  usage_date date not null default ((now() at time zone 'utc')::date),
  usage_count integer not null default 0 check (usage_count between 0 and 5),
  primary key (user_id, usage_date)
);

alter table public.ai_orientation_daily_usage enable row level security;
revoke all on public.ai_orientation_daily_usage from anon, authenticated;

create or replace function public.reserve_object_ai_orientation(p_object_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  current_count integer;
begin
  if actor is null then raise exception 'Inicia sesion para solicitar un analisis.'; end if;
  if not exists (select 1 from public.objects o where o.id = p_object_id and o.owner_id = actor) then
    raise exception 'Solo puedes analizar un objeto de tu cuenta.';
  end if;

  insert into public.ai_orientation_daily_usage(user_id, usage_date, usage_count)
  values (actor, (now() at time zone 'utc')::date, 0)
  on conflict (user_id, usage_date) do nothing;

  select usage_count into current_count
  from public.ai_orientation_daily_usage
  where user_id = actor and usage_date = (now() at time zone 'utc')::date
  for update;

  if current_count >= 5 then
    raise exception 'Alcanzaste el limite de 5 analisis por dia. Intenta de nuevo manana.';
  end if;

  update public.ai_orientation_daily_usage
  set usage_count = current_count + 1
  where user_id = actor and usage_date = (now() at time zone 'utc')::date;

  return current_count + 1;
end;
$$;

revoke all on function public.reserve_object_ai_orientation(uuid) from public, anon;
grant execute on function public.reserve_object_ai_orientation(uuid) to authenticated;
