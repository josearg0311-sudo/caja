-- saas-core · lanzamiento comercial y transición de los usuarios actuales. PROPUESTA: no aplicada en ningún proyecto.
-- Orden: 001 → 003 → 004 → 002. Aplicar esto NO inicia ningún plazo: mientras no haya anuncio, todos siguen con acceso completo.
-- El plazo empieza únicamente cuando el propietario publica el anuncio desde su panel (saas_admin_anunciar).
begin;

create table saas.launches (
  product_key text primary key references saas.products, dias int not null default 60 check (dias > 0), anunciado timestamptz, fin timestamptz,
  check ((anunciado is null) = (fin is null)), check (fin is null or fin = anunciado + make_interval(hours => dias * 24)));
insert into saas.launches (product_key) values ('caja');   -- sin fecha: todavía no se anuncia

-- "Usuario actual": tenía datos de CAJA en la nube al publicarse el anuncio, o el propietario lo reconoció después.
create table saas.launch_users (
  id uuid primary key default gen_random_uuid(), product_key text not null references saas.launches, issuer text not null, subject text not null,
  estado text not null check (estado in ('actual','pedido','negado')), visto timestamptz, creado timestamptz not null default now(), unique (product_key, issuer, subject));
alter table saas.launches enable row level security; alter table saas.launch_users enable row level security;

-- acceso sin pago: todos antes del anuncio; después, los usuarios actuales hasta que acaba su plazo
create function saas.cortesia(p_iss text, p_sub text, p_producto text) returns jsonb language sql stable set search_path = '' as $$
  select case when l.anunciado is null then jsonb_build_object('estado', 'active', 'acceso', 'total', 'libre', true)
      when u.id is null then null
      when now() < l.fin then jsonb_build_object('estado', 'active', 'acceso', 'total', 'transicion', true, 'periodo_fin', extract(epoch from l.fin)::bigint, 'anuncio', extract(epoch from l.anunciado)::bigint)
      else jsonb_build_object('estado', 'expired', 'acceso', 'lectura', 'transicion', true, 'periodo_fin', extract(epoch from l.fin)::bigint) end
  from saas.launches l left join saas.launch_users u on u.product_key = l.product_key and u.issuer = p_iss and u.subject = p_sub and u.estado = 'actual'
  where l.product_key = p_producto and not exists (select 1 from saas.app_identities i join saas.accounts a on a.id = i.account_id where i.issuer = p_iss and i.subject = p_sub and not a.activa) $$;

-- misma función de 001: manda el plan o el acceso del propietario; si no dan acceso, la cortesía
create or replace function public.saas_licencia(p_iss text, p_sub text, p_producto text) returns jsonb language sql stable security definer set search_path = '' as $$
  with p as (select to_jsonb(r) as j from (select e.estado, case when e.total then 'total' else 'lectura' end as acceso, e.dueno, e.periodo, e.cancela as cancela_al_cierre, e.manual,
      extract(epoch from e.prueba_fin)::bigint as prueba_fin, extract(epoch from e.periodo_fin)::bigint as periodo_fin, extract(epoch from e.gracia_fin)::bigint as gracia_fin
    from saas.app_identities i join saas.entitlements e on e.account_id = i.account_id where i.issuer = p_iss and i.subject = p_sub and e.product_key = p_producto order by e.orden, e.creado desc limit 1) r),
  c as (select saas.cortesia(p_iss, p_sub, p_producto) as j)
  select case when p.j ->> 'acceso' = 'total' then p.j when c.j ->> 'acceso' = 'total' then c.j when p.j is null or p.j ->> 'estado' = 'incomplete' then coalesce(c.j, p.j) else p.j end from c left join p on true $$;

-- los precios se publican con el anuncio; antes no se ven ni se pueden contratar
create or replace function public.saas_planes(p_producto text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'periodo', periodo, 'moneda', moneda, 'importe', importe, 'prueba_dias', prueba_dias) order by periodo desc), '[]') from saas.plans
  where product_key = p_producto and activo and not exists (select 1 from saas.launches l where l.product_key = p_producto and l.anunciado is null) $$;
create function saas.exige_anuncio() returns trigger language plpgsql set search_path = '' as $$ begin
  if exists (select 1 from saas.launches where product_key = new.product_key and anunciado is null) then perform saas.regla('Los planes todavía no están disponibles.'); end if; return new; end $$;
create trigger exige_anuncio before insert on saas.payment_requests for each row execute function saas.exige_anuncio();
create trigger exige_anuncio before insert on saas.subscriptions for each row execute function saas.exige_anuncio();

-- quien contrata durante la transición no pierde días gratis: su plan empieza cuando ella termina
create or replace function saas.inicio_plan(p_cuenta uuid, p_producto text) returns timestamptz language sql stable set search_path = '' as $$
  select greatest(now(), (select max(l.fin) from saas.launches l join saas.launch_users u on u.product_key = l.product_key and u.estado = 'actual' join saas.app_identities i on i.issuer = u.issuer and i.subject = u.subject where i.account_id = p_cuenta and l.product_key = p_producto)) $$;

-- Lo único público: si hubo anuncio y hasta cuándo. Lo usa la app de quien no tiene cuenta.
create function public.saas_aviso(p_producto text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('anunciado', extract(epoch from anunciado)::bigint, 'fin', extract(epoch from fin)::bigint) from saas.launches where product_key = p_producto $$;

-- ---------- cliente ----------
create function public.saas_aviso_visto(p_iss text, p_sub text, p_producto text) returns void language sql security definer set search_path = '' as $$
  update saas.launch_users set visto = now() where product_key = p_producto and issuer = p_iss and subject = p_sub and visto is null $$;
-- usaba CAJA sin nube y creó su cuenta después del anuncio: lo pide, y decide el propietario
create function public.saas_reconocer(p_iss text, p_sub text, p_producto text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from saas.launches where product_key = p_producto and now() between anunciado and fin) then perform saas.regla('El periodo de transición no está vigente.'); end if;
  insert into saas.launch_users (product_key, issuer, subject, estado) values (p_producto, p_iss, p_sub, 'pedido') on conflict do nothing;
  if not found then perform saas.regla('Ya lo habías pedido. Te avisaremos aquí.'); end if;
  insert into saas.audit_log (actor, accion, product_key) values ('cliente:' || p_sub, 'reconocimiento_pedido', p_producto); end $$;

-- ---------- propietario ----------
-- cuentas con datos de CAJA, sin contar al propietario ni otros accesos permanentes
create function saas.usuarios_caja(p_iss text) returns setof text language sql stable set search_path = '' as $$
  select d.user_id::text from public.caja_datos d where not exists (select 1 from saas.app_identities i join saas.grants g on g.account_id = i.account_id and g.product_key = 'caja' and g.activo where i.issuer = p_iss and i.subject = d.user_id::text) $$;

create function public.saas_admin_lanzamiento(p_iss text, p_sub text, p_producto text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare l saas.launches; begin
  perform saas.exige_propietario(p_iss, p_sub, p_producto); select * into l from saas.launches where product_key = p_producto;
  if not found then perform saas.regla('Este producto no tiene un lanzamiento preparado.'); end if;
  return (with u as (select lu.*, a.email::text as correo, a.created_at as cuenta_desde, exists (select 1 from saas.app_identities i join saas.entitlements e on e.account_id = i.account_id where i.issuer = lu.issuer and i.subject = lu.subject and e.product_key = p_producto and e.total) as con_plan
      from saas.launch_users lu left join auth.users a on a.id::text = lu.subject where lu.product_key = p_producto)
    select jsonb_build_object('dias', l.dias, 'anunciado', extract(epoch from l.anunciado)::bigint, 'fin', extract(epoch from l.fin)::bigint,
      'actuales', case when l.anunciado is null then (select count(*) from saas.usuarios_caja(p_iss)) else (select count(*) from u where estado = 'actual') end,
      'vieron', (select count(*) from u where estado = 'actual' and visto is not null), 'con_plan', (select count(*) from u where estado = 'actual' and con_plan),
      'correos', case when l.anunciado is null then (select coalesce(jsonb_agg(a.email), '[]') from saas.usuarios_caja(p_iss) s join auth.users a on a.id::text = s where a.email is not null) else (select coalesce(jsonb_agg(correo), '[]') from u where estado = 'actual' and not con_plan and correo is not null) end,
      'sin_ver', (select coalesce(jsonb_agg(correo), '[]') from u where estado = 'actual' and visto is null and not con_plan and correo is not null),
      'pedidos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'correo', correo, 'cuenta_desde', cuenta_desde, 'pedido', creado) order by creado), '[]') from u where estado = 'pedido'),
      'hay_plan', exists (select 1 from saas.plans where product_key = p_producto and activo),
      'hay_medio', not exists (select 1 from saas.plans p where p.product_key = p_producto and p.activo and not exists (select 1 from saas.payment_methods m where m.product_key = p_producto and m.activo and m.moneda = p.moneda)))); end $$;

-- ÚNICO inicio del plazo. Una sola vez: no se repite ni se adelanta. La lista de usuarios actuales se fija en el mismo instante.
create function public.saas_admin_anunciar(p_iss text, p_sub text, p_producto text, p_confirma text) returns void language plpgsql security definer set search_path = '' as $$
declare quien text := saas.exige_propietario(p_iss, p_sub, p_producto); l saas.launches; n int; begin
  select * into l from saas.launches where product_key = p_producto for update;
  if not found or p_producto <> 'caja' then perform saas.regla('Este producto no tiene un lanzamiento preparado.'); end if;
  if l.anunciado is not null then perform saas.regla('El lanzamiento ya se anunció. El plazo no cambia.'); end if;
  if p_confirma is distinct from 'ANUNCIAR' then perform saas.regla('Escribe ANUNCIAR para confirmar.'); end if;
  if not exists (select 1 from saas.plans where product_key = p_producto and activo) then perform saas.regla('Primero publica al menos un precio.'); end if;
  if exists (select 1 from saas.plans p where p.product_key = p_producto and p.activo and not exists (select 1 from saas.payment_methods m where m.product_key = p_producto and m.activo and m.moneda = p.moneda)) then perform saas.regla('Falta un medio de pago para la moneda de tus planes.'); end if;
  insert into saas.launch_users (product_key, issuer, subject, estado) select p_producto, p_iss, s, 'actual' from saas.usuarios_caja(p_iss) s; get diagnostics n = row_count;
  update saas.launches set anunciado = now(), fin = now() + make_interval(hours => dias * 24) where product_key = p_producto returning * into l;
  insert into saas.audit_log (actor, accion, product_key, detalle) values (quien, 'lanzamiento_anunciado', p_producto, n || ' usuarios actuales · ' || l.dias || ' días · hasta ' || to_char(l.fin at time zone 'America/Lima', 'YYYY-MM-DD HH24:MI')); end $$;

create function public.saas_admin_reconocer(p_iss text, p_sub text, p_producto text, p_id uuid, p_acepta boolean) returns void language plpgsql security definer set search_path = '' as $$
declare quien text := saas.exige_propietario(p_iss, p_sub, p_producto); v saas.launch_users; begin
  update saas.launch_users set estado = case when p_acepta then 'actual' else 'negado' end where id = p_id and product_key = p_producto and estado = 'pedido' returning * into v;
  if not found then perform saas.regla('Ese pedido ya se resolvió.'); end if;
  insert into saas.audit_log (actor, accion, product_key, detalle) values (quien, case when p_acepta then 'reconocimiento_aceptado' else 'reconocimiento_negado' end, p_producto, v.subject); end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as s, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'public' and p.proname like 'saas\_%') or n.nspname = 'saas' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.s);
    if f.nspname = 'public' then execute format('grant execute on function %s to service_role', f.s); end if;
  end loop; end $$;
grant execute on function public.saas_aviso(text) to anon, authenticated;
commit;
