-- imita lo mínimo de Supabase para probar en un Postgres vacío
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text, created_at timestamptz default now());
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;
grant usage on schema auth, public to anon, authenticated, service_role; grant execute on all functions in schema auth to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create table public.caja_datos (user_id uuid primary key default auth.uid(), datos jsonb default '{}', version bigint default 1);
alter table public.caja_datos enable row level security; grant select, insert, update on public.caja_datos to authenticated;
create policy v on public.caja_datos for select to authenticated using (auth.uid() = user_id);
create policy c on public.caja_datos for insert to authenticated with check (auth.uid() = user_id);
create policy u on public.caja_datos for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
