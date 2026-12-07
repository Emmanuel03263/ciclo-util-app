-- Ciclo Util: retirar la cuota de orientación con IA que ya no se utiliza.
-- La migración conserva el historial y limpia la función y tabla auxiliares.

drop function if exists public.reserve_object_ai_orientation(uuid);
drop table if exists public.ai_orientation_daily_usage;
