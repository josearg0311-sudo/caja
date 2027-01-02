-- saas-core · base de licencias. PROPUESTA: no aplicada en ningún proyecto.
-- El esquema "saas" no se expone en la API. Solo el backend (service_role) entra, y solo por las funciones public.saas_*.
begin;
create schema saas;
revoke all on schema saas from public, anon, authenticated;

create table saas.products (key text primary key check (key in ('caja','foco','rr','comando','gym')), nombre text not null, gracia_dias int not null default 0 check (gracia_dias between 0 and 60));
insert into saas.products (key, nombre) values ('caja','CAJA'),('foco','FOCO'),('rr','R&R'),('comando','COMANDO'),('gym','GYM');

create table saas.plans (
  id uuid primary key default gen_random_uuid(), product_key text not null references saas.products, periodo text not null check (periodo in ('mensual','anual')),
  moneda text not null check (moneda ~ '^[A-Z]{3}$'), importe numeric(12,2) not null check (importe > 0), prueba_dias int not null default 0 check (prueba_dias between 0 and 90),
  activo boolean not null default false, creado timestamptz not null default now());

create table saas.accounts (id uuid primary key default gen_random_uuid(), tipo text not null default 'individual' check (tipo in ('individual','estudio')), activa boolean not null default true, creado timestamptz not null default now());

-- una identidad es (emisor, usuario) de un token ya validado. Nunca se enlaza por correo.
create table saas.app_identities (issuer text not null, subject text not null, account_id uuid not null references saas.accounts on delete cascade, creado timestamptz not null default now(), primary key (issuer, subject));
create index on saas.app_identities (account_id);

create table saas.subscriptions (
  id uuid primary key default gen_random_uuid(), account_id uuid not null references saas.accounts, product_key text not null references saas.products, plan_id uuid not null references saas.plans,
  periodo text not null, moneda text not null, importe numeric(12,2) not null, prueba_dias int not null,   -- copia de lo que aceptó el cliente
  proveedor text not null, external_id text, estado_proveedor text not null default 'pending' check (estado_proveedor in ('pending','authorized','paused','cancelled')),
  prueba_fin timestamptz, proxima_fecha timestamptz, creado timestamptz not null default now(), actualizado timestamptz not null default now(), unique (proveedor, external_id));
create index on saas.subscriptions (account_id, product_key);

create table saas.payments (
  proveedor text not null, external_id text not null, subscription_id uuid not null references saas.subscriptions, estado text not null,
  importe numeric(12,2) not null, moneda text not null, pagado timestamptz, actualizado timestamptz not null default now(), primary key (proveedor, external_id));
create index on saas.payments (subscription_id);

-- accesos dados a mano (propietario). Solo se crean desde SQL administrativo.
create table saas.grants (account_id uuid not null references saas.accounts, product_key text not null references saas.products, activo boolean not null default true, creado timestamptz not null default now(), primary key (account_id, product_key));

create table saas.webhook_events (proveedor text not null, external_id text not null, tipo text not null, estado text not null default 'recibido' check (estado in ('recibido','procesado','ignorado','error')), intentos int not null default 1, recibido timestamptz not null default now(), procesado timestamptz, primary key (proveedor, external_id));
create table saas.audit_log (id bigint generated always as identity primary key, fecha timestamptz not null default now(), actor text not null, accion text not null, account_id uuid, product_key text, detalle text);

do $$ declare t text; begin for t in select tablename from pg_tables where schemaname = 'saas' loop execute format('alter table saas.%I enable row level security', t); end loop; end $$;

-- El estado se DERIVA de los pagos confirmados; no se acumula. Un aviso repetido o fuera de orden da el mismo resultado.
create view saas.estado_suscripciones as
select s.id, s.account_id, s.product_key, s.plan_id, s.periodo, s.proveedor, s.external_id, s.creado, s.estado_proveedor, s.prueba_fin, x.hasta as periodo_fin, x.gracia_fin,
  case when x.devuelto and x.pagado_hasta is null then 'suspended'
       when s.estado_proveedor = 'cancelled' then case when x.hasta > now() then 'canceled' when x.hasta is null then 'incomplete' else 'expired' end
       when x.hasta is null then 'incomplete'
       when x.pagado_hasta is null and s.prueba_fin > now() then 'trialing'
       when x.pagado_hasta > now() then 'active'
       when x.gracia_fin > now() then 'past_due'
       else 'expired' end as estado
from saas.subscriptions s join saas.products p on p.key = s.product_key
cross join lateral (select max(y.pagado + case s.periodo when 'anual' then interval '1 year' else interval '1 month' end) filter (where y.estado = 'approved') as pagado_hasta,
    coalesce(bool_or(y.estado in ('refunded','charged_back')), false) as devuelto from saas.payments y where y.subscription_id = s.id) q
cross join lateral (select q.pagado_hasta, q.devuelto, greatest(q.pagado_hasta, s.prueba_fin) as hasta, greatest(q.pagado_hasta, s.prueba_fin) + make_interval(days => p.gracia_dias) as gracia_fin) x;

-- permiso efectivo por cuenta y producto
create view saas.entitlements as
select g.account_id, g.product_key, 'active'::text as estado, true as total, true as dueno, null::text as periodo, null::timestamptz as prueba_fin, null::timestamptz as periodo_fin, null::timestamptz as gracia_fin, false as cancela, 0 as orden, g.creado, false as manual
from saas.grants g join saas.accounts a on a.id = g.account_id and a.activa where g.activo
union all
select e.account_id, e.product_key, case when a.activa then e.estado else 'suspended' end, a.activa and e.estado in ('active','trialing','past_due','canceled'), false, e.periodo, e.prueba_fin, e.periodo_fin, e.gracia_fin, e.estado_proveedor = 'cancelled',
  case e.estado when 'active' then 1 when 'trialing' then 2 when 'canceled' then 3 when 'past_due' then 4 when 'suspended' then 5 when 'expired' then 6 else 7 end, e.creado, false
from saas.estado_suscripciones e join saas.accounts a on a.id = e.account_id;

create function public.saas_licencia(p_iss text, p_sub text, p_producto text) returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(r) from (select e.estado, case when e.total then 'total' else 'lectura' end as acceso, e.dueno, e.periodo, e.cancela as cancela_al_cierre, e.manual,
      extract(epoch from e.prueba_fin)::bigint as prueba_fin, extract(epoch from e.periodo_fin)::bigint as periodo_fin, extract(epoch from e.gracia_fin)::bigint as gracia_fin
    from saas.app_identities i join saas.entitlements e on e.account_id = i.account_id where i.issuer = p_iss and i.subject = p_sub and e.product_key = p_producto order by e.orden, e.creado desc limit 1) r $$;

create function public.saas_planes(p_producto text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'periodo', periodo, 'moneda', moneda, 'importe', importe, 'prueba_dias', prueba_dias) order by periodo desc), '[]') from saas.plans where product_key = p_producto and activo $$;

create function public.saas_iniciar(p_iss text, p_sub text, p_producto text, p_plan uuid, p_proveedor text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c uuid; p saas.plans; s saas.subscriptions; prueba int; begin
  perform pg_advisory_xact_lock(hashtextextended(p_iss || '|' || p_sub, 0));
  select account_id into c from saas.app_identities where issuer = p_iss and subject = p_sub;
  if c is null then insert into saas.accounts default values returning id into c; insert into saas.app_identities values (p_iss, p_sub, c); end if;
  if not (select activa from saas.accounts where id = c) then raise exception 'cuenta suspendida' using errcode = 'P0403'; end if;
  select * into p from saas.plans where id = p_plan and product_key = p_producto and activo;
  if not found then raise exception 'plan no disponible' using errcode = 'P0404'; end if;
  if exists (select 1 from saas.entitlements where account_id = c and product_key = p_producto and total and not cancela) then raise exception 'ya tiene un plan' using errcode = 'P0409'; end if;
  if (select count(*) from saas.subscriptions where account_id = c and creado > now() - interval '1 hour') >= 5 then raise exception 'demasiados intentos' using errcode = 'P0429'; end if;
  -- otra compra de esta cuenta se está creando en este momento (doble toque, dos pestañas)
  if exists (select 1 from saas.subscriptions where account_id = c and product_key = p_producto and external_id is null and creado > now() - interval '30 seconds') then raise exception 'compra en curso' using errcode = 'P0425'; end if;
  -- una sola prueba gratis por cuenta y producto
  prueba := case when exists (select 1 from saas.subscriptions where account_id = c and product_key = p_producto and prueba_fin is not null) then 0 else p.prueba_dias end;
  insert into saas.subscriptions (account_id, product_key, plan_id, periodo, moneda, importe, prueba_dias, proveedor) values (c, p_producto, p.id, p.periodo, p.moneda, p.importe, prueba, p_proveedor) returning * into s;
  return to_jsonb(s); end $$;

-- suscripciones que la pasarela todavía podría cobrar: se cierran antes de abrir otra y al cancelar
create function public.saas_abiertas(p_iss text, p_sub text, p_producto text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.external_id, 'estado', e.estado, 'proveedor', e.proveedor) order by e.creado desc), '[]') from saas.app_identities i join saas.estado_suscripciones e on e.account_id = i.account_id
  where i.issuer = p_iss and i.subject = p_sub and e.product_key = p_producto and e.external_id is not null and e.estado_proveedor <> 'cancelled' $$;

create function public.saas_evento(p_proveedor text, p_id text, p_tipo text) returns boolean language plpgsql security definer set search_path = '' as $$
declare e text; begin   -- true: hay que procesarlo
  insert into saas.webhook_events (proveedor, external_id, tipo) values (p_proveedor, p_id, p_tipo) on conflict (proveedor, external_id) do update set intentos = saas.webhook_events.intentos + 1 returning estado into e;
  return e in ('recibido','error'); end $$;
create function public.saas_evento_fin(p_proveedor text, p_id text, p_estado text) returns void language sql security definer set search_path = '' as $$
  update saas.webhook_events set estado = p_estado, procesado = now() where proveedor = p_proveedor and external_id = p_id $$;

-- p_ref es nuestra referencia (subscriptions.id) tal como la devuelve la pasarela al consultarla
create function public.saas_aplicar_suscripcion(p_proveedor text, p_id text, p_ref text, p_estado text, p_importe numeric, p_moneda text, p_proxima timestamptz) returns boolean language plpgsql security definer set search_path = '' as $$
declare s saas.subscriptions; begin
  select * into s from saas.subscriptions where id::text = p_ref and proveedor = p_proveedor for update;
  if not found or (s.external_id is not null and s.external_id <> p_id) then return false; end if;
  if p_importe is distinct from s.importe or p_moneda is distinct from s.moneda then insert into saas.audit_log (actor, accion, account_id, product_key, detalle) values ('webhook', 'importe_no_coincide', s.account_id, s.product_key, s.id::text); return false; end if;
  update saas.subscriptions set external_id = p_id, actualizado = now(), proxima_fecha = p_proxima,
    estado_proveedor = case when s.estado_proveedor = 'cancelled' then 'cancelled' else p_estado end,   -- cancelar es definitivo: un aviso viejo no la revive
    prueba_fin = case when s.prueba_fin is null and p_estado = 'authorized' and s.prueba_dias > 0 then now() + make_interval(days => s.prueba_dias) else s.prueba_fin end where id = s.id;
  if s.estado_proveedor <> 'cancelled' and p_estado is distinct from s.estado_proveedor then insert into saas.audit_log (actor, accion, account_id, product_key, detalle) values ('webhook', 'suscripcion_' || p_estado, s.account_id, s.product_key, s.id::text); end if;
  return true; end $$;

-- p_suscripcion null: actualiza un pago ya conocido (devolución, contracargo)
create function public.saas_aplicar_pago(p_proveedor text, p_id text, p_suscripcion text, p_estado text, p_importe numeric, p_moneda text, p_pagado timestamptz, p_actualizado timestamptz) returns boolean language plpgsql security definer set search_path = '' as $$
declare s saas.subscriptions; n int; begin
  select s2.* into s from saas.subscriptions s2 where s2.proveedor = p_proveedor and (s2.external_id = p_suscripcion or (p_suscripcion is null and s2.id = (select subscription_id from saas.payments where proveedor = p_proveedor and external_id = p_id))) for update;
  if not found then return false; end if;
  if p_estado = 'approved' and (p_importe is distinct from s.importe or p_moneda is distinct from s.moneda or p_pagado is null) then insert into saas.audit_log (actor, accion, account_id, product_key, detalle) values ('webhook', 'pago_no_coincide', s.account_id, s.product_key, p_id); return false; end if;
  insert into saas.payments as y values (p_proveedor, p_id, s.id, p_estado, p_importe, p_moneda, p_pagado, p_actualizado)
    on conflict (proveedor, external_id) do update set estado = excluded.estado, pagado = excluded.pagado, actualizado = excluded.actualizado where y.actualizado <= excluded.actualizado and y.subscription_id = excluded.subscription_id;
  get diagnostics n = row_count; return n > 0; end $$;

-- PROPIETARIO: solo desde el editor SQL del panel (rol postgres). Ni la API ni el backend pueden llamarla.
create function saas.dar_acceso_propietario(p_iss text, p_sub text, p_productos text[], p_actor text, p_activo boolean default true) returns uuid language plpgsql set search_path = '' as $$
declare c uuid; k text; begin
  select account_id into c from saas.app_identities where issuer = p_iss and subject = p_sub;
  if c is null then insert into saas.accounts default values returning id into c; insert into saas.app_identities values (p_iss, p_sub, c); end if;
  foreach k in array p_productos loop
    insert into saas.grants (account_id, product_key, activo) values (c, k, p_activo) on conflict (account_id, product_key) do update set activo = excluded.activo;
    insert into saas.audit_log (actor, accion, account_id, product_key) values (p_actor, case when p_activo then 'propietario_otorgado' else 'propietario_retirado' end, c, k);
  end loop; return c; end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as s, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'public' and p.proname like 'saas\_%') or n.nspname = 'saas' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.s);
    if f.nspname = 'public' then execute format('grant execute on function %s to service_role', f.s); end if;
  end loop; end $$;
commit;
