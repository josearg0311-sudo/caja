-- Aplicar SOLO al encender el cobro y DESPUÉS de dar el acceso de propietario: desde aquí, guardar en la nube de CAJA exige plan.
-- Leer no cambia. No toca nido_caja (COMANDO) ni las tablas de otros productos.
begin;
create function saas.caja_exige_plan() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' and not exists (
    select 1 from saas.app_identities i join saas.entitlements e on e.account_id = i.account_id
    where i.issuer = (auth.jwt() ->> 'iss') and i.subject = auth.uid()::text and e.product_key = 'caja' and e.total)
  then raise sqlstate 'PT402' using message = 'plan inactivo'; end if;   -- PostgREST responde 402 y la app deja el cambio en cola
  return new;
end $$;
revoke all on function saas.caja_exige_plan() from public, anon, authenticated, service_role;
create trigger caja_exige_plan before insert or update on public.caja_datos for each row execute function saas.caja_exige_plan();
commit;
