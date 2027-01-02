-- Aplicar la última, después de 004 y de dar el acceso de propietario. Mientras no se publique el anuncio no bloquea a nadie;
-- después, guardar en la nube de CAJA exige plan, transición vigente o acceso de propietario.
-- Leer no cambia. No toca nido_caja (COMANDO) ni las tablas de otros productos.
begin;
do $$ begin if to_regclass('saas.launches') is null then raise exception 'Falta 004_transicion.sql: sin ella, los usuarios actuales quedarían bloqueados hoy.'; end if; end $$;
create function saas.caja_exige_plan() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' and (public.saas_licencia(auth.jwt() ->> 'iss', auth.uid()::text, 'caja') ->> 'acceso') is distinct from 'total'   -- la misma respuesta que firma el servicio
  then raise sqlstate 'PT402' using message = 'plan inactivo'; end if;   -- PostgREST responde 402 y la app deja el cambio en cola
  return new;
end $$;
revoke all on function saas.caja_exige_plan() from public, anon, authenticated, service_role;
create trigger caja_exige_plan before insert or update on public.caja_datos for each row execute function saas.caja_exige_plan();
commit;
