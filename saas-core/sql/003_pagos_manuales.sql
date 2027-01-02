-- saas-core · pagos manuales (Yape, Plin, transferencia). PROPUESTA: no aplicada en ningún proyecto.
-- Orden: 001 → 003 → 004 → (lo último) 002. No depende de ninguna pasarela ni toca datos de CAJA.
begin;

-- Un solo propietario por producto. Se nombra únicamente desde SQL administrativo: ni la API ni el backend pueden cambiarlo.
create table saas.owners (product_key text primary key references saas.products, issuer text not null, subject text not null, creado timestamptz not null default now());

-- A dónde paga el cliente. Las filas no se editan: cambiar un dato crea otra, así cada solicitud conserva lo que el cliente vio.
create table saas.payment_methods (
  id uuid primary key default gen_random_uuid(), product_key text not null references saas.products, tipo text not null check (tipo in ('yape','plin','transferencia')),
  titular text not null check (titular <> ''), banco text, numero text not null, cci text, moneda text not null check (moneda in ('PEN','USD')), activo boolean not null default true, creado timestamptz not null default now(),
  check (case when tipo = 'transferencia' then banco is not null and numero ~ '^[0-9]{8,20}$' and (cci is null or cci ~ '^[0-9]{20}$') else numero ~ '^9[0-9]{8}$' and banco is null and cci is null and moneda = 'PEN' end));
create index on saas.payment_methods (product_key) where activo;
-- precios: un plan activo por periodo. Cambiar el precio desactiva el anterior y crea otro.
create unique index plan_activo_unico on saas.plans (product_key, periodo) where activo;

create table saas.payment_requests (
  id uuid primary key default gen_random_uuid(), codigo text not null unique, account_id uuid not null references saas.accounts, product_key text not null references saas.products, plan_id uuid not null references saas.plans,
  periodo text not null, moneda text not null, importe numeric(12,2) not null,   -- copia de lo que aceptó el cliente
  correo text,                                                                   -- solo para que el propietario lo reconozca; nunca enlaza cuentas
  estado text not null default 'pendiente' check (estado in ('pendiente','en_revision','aprobado','rechazado','desistido','anulado')),
  metodo_id uuid references saas.payment_methods, operacion text, fecha_pago date, reportado timestamptz, motivo text, decidido timestamptz, creado timestamptz not null default now(),
  version int not null default 1,                                                -- sube sola con cada cambio; el propietario decide sobre la versión que vio
  check (estado not in ('en_revision','aprobado','anulado') or (metodo_id is not null and operacion is not null and fecha_pago is not null)));
create unique index solicitud_abierta_unica on saas.payment_requests (account_id, product_key) where estado in ('pendiente','en_revision');
create index on saas.payment_requests (product_key, estado, creado);
create index on saas.payment_requests (operacion);
create function saas.sube_version() returns trigger language plpgsql set search_path = '' as $$ begin new.version := old.version + 1; return new; end $$;
create trigger sube_version before update on saas.payment_requests for each row execute function saas.sube_version();

-- Un periodo por pago aprobado. "ancla" + "meses" evita que un plan del día 31 pierda días en cada renovación.
create table saas.license_periods (
  solicitud_id uuid primary key references saas.payment_requests, account_id uuid not null references saas.accounts, product_key text not null references saas.products, periodo text not null,
  ancla timestamptz not null, meses int not null check (meses > 0), desde timestamptz not null, hasta timestamptz not null check (hasta > desde), no_renueva timestamptz, anulado timestamptz, creado timestamptz not null default now());
create index on saas.license_periods (account_id, product_key, hasta desc) where anulado is null;

alter table saas.audit_log add column solicitud_id uuid;
create function saas.auditoria_fija() returns trigger language plpgsql set search_path = '' as $$ begin raise exception 'la auditoría no se modifica'; end $$;
create trigger auditoria_fija before update or delete or truncate on saas.audit_log for each statement execute function saas.auditoria_fija();

do $$ declare t text; begin foreach t in array array['owners','payment_methods','payment_requests','license_periods'] loop execute format('alter table saas.%I enable row level security', t); end loop; end $$;

-- misma vista de 001 más los periodos manuales
create or replace view saas.entitlements as
select g.account_id, g.product_key, 'active'::text as estado, true as total, true as dueno, null::text as periodo, null::timestamptz as prueba_fin, null::timestamptz as periodo_fin, null::timestamptz as gracia_fin, false as cancela, 0 as orden, g.creado, false as manual
from saas.grants g join saas.accounts a on a.id = g.account_id and a.activa where g.activo
union all
select e.account_id, e.product_key, case when a.activa then e.estado else 'suspended' end, a.activa and e.estado in ('active','trialing','past_due','canceled'), false, e.periodo, e.prueba_fin, e.periodo_fin, e.gracia_fin, e.estado_proveedor = 'cancelled',
  case e.estado when 'active' then 1 when 'trialing' then 2 when 'canceled' then 3 when 'past_due' then 4 when 'suspended' then 5 when 'expired' then 6 else 7 end, e.creado, false
from saas.estado_suscripciones e join saas.accounts a on a.id = e.account_id
union all
select l.account_id, l.product_key, case when a.activa then x.estado else 'suspended' end, a.activa and x.estado <> 'expired', false, l.periodo, null, l.hasta, x.gracia_fin, l.no_renueva is not null,
  case x.estado when 'active' then 1 when 'canceled' then 3 when 'past_due' then 4 else 6 end, l.creado, true
from (select distinct on (account_id, product_key) * from saas.license_periods where anulado is null order by account_id, product_key, hasta desc) l
join saas.accounts a on a.id = l.account_id join saas.products p on p.key = l.product_key
cross join lateral (select l.hasta + make_interval(days => p.gracia_dias) as gracia_fin) g
cross join lateral (select g.gracia_fin, case when l.hasta > now() then case when l.no_renueva is null then 'active' else 'canceled' end when g.gracia_fin > now() and l.no_renueva is null then 'past_due' else 'expired' end as estado) x;

-- ---------- ayudas internas ----------
create function saas.cuenta(p_iss text, p_sub text) returns uuid language sql stable set search_path = '' as $$ select account_id from saas.app_identities where issuer = p_iss and subject = p_sub $$;
create function saas.exige_propietario(p_iss text, p_sub text, p_producto text) returns text language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from saas.owners where product_key = p_producto and issuer = p_iss and subject = p_sub) then raise exception 'no es el propietario' using errcode = 'P0430'; end if;
  return 'propietario:' || p_sub; end $$;
create function saas.regla(p_mensaje text) returns void language plpgsql set search_path = '' as $$ begin raise exception '%', p_mensaje using errcode = 'P0422'; end $$;
-- ¿parece un número de tarjeta? (Luhn). No se guarda ninguno, ni por error del cliente ni del propietario.
create function saas.parece_tarjeta(p text, p_min int default 13) returns boolean language sql immutable set search_path = '' as $$
  select exists (select 1 from regexp_matches(regexp_replace(coalesce(p, ''), '[ .-]', '', 'g'), '\d+', 'g') m
    cross join lateral (select m[1] as d) n where length(d) between p_min and 19 and d ~ '^[3-6]'
      and (select sum(case when (length(d) - i) % 2 = 1 then (case when v * 2 > 9 then v * 2 - 9 else v * 2 end) else v end) from generate_series(1, length(d)) i cross join lateral (select substr(d, i, 1)::int as v) z) % 10 = 0) $$;

-- ---------- cliente ----------
create function public.saas_solicitar(p_iss text, p_sub text, p_producto text, p_plan uuid, p_correo text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c uuid; p saas.plans; s saas.payment_requests; begin
  perform pg_advisory_xact_lock(hashtextextended(p_iss || '|' || p_sub, 0));
  c := saas.cuenta(p_iss, p_sub);
  if c is null then insert into saas.accounts default values returning id into c; insert into saas.app_identities values (p_iss, p_sub, c); end if;
  if not (select activa from saas.accounts where id = c) then raise exception 'cuenta suspendida' using errcode = 'P0403'; end if;
  select * into p from saas.plans where id = p_plan and product_key = p_producto and activo;
  if not found then raise exception 'plan no disponible' using errcode = 'P0404'; end if;
  -- el acceso permanente o una suscripción automática viva no necesitan pago manual; un plan manual sí se puede renovar antes
  if exists (select 1 from saas.entitlements where account_id = c and product_key = p_producto and total and not manual and not cancela) then raise exception 'ya tiene un plan' using errcode = 'P0409'; end if;
  select * into s from saas.payment_requests where account_id = c and product_key = p_producto and estado in ('pendiente','en_revision');
  if found then
    if s.plan_id = p_plan then return jsonb_build_object('id', s.id, 'codigo', s.codigo); end if;   -- doble toque: es la misma
    perform saas.regla('Ya tienes una solicitud abierta. Ciérrala antes de elegir otro plan.');
  end if;
  if not exists (select 1 from saas.payment_methods where product_key = p_producto and activo and moneda = p.moneda) then perform saas.regla('Todavía no hay un medio de pago disponible para este plan.'); end if;
  if (select count(*) from saas.payment_requests where account_id = c and creado > now() - interval '1 hour') >= 5 then raise exception 'demasiados intentos' using errcode = 'P0429'; end if;
  insert into saas.payment_requests (codigo, account_id, product_key, plan_id, periodo, moneda, importe, correo)
    values (upper(p_producto) || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), c, p_producto, p.id, p.periodo, p.moneda, p.importe, p_correo) returning * into s;
  insert into saas.audit_log (actor, accion, account_id, product_key, solicitud_id, detalle) values ('cliente:' || p_sub, 'pago_solicitado', c, p_producto, s.id, s.periodo || ' ' || s.moneda || ' ' || s.importe);
  return jsonb_build_object('id', s.id, 'codigo', s.codigo); end $$;

create function public.saas_reportar(p_iss text, p_sub text, p_producto text, p_solicitud uuid, p_metodo uuid, p_operacion text, p_fecha date) returns void language plpgsql security definer set search_path = '' as $$
declare s saas.payment_requests; op text := upper(regexp_replace(coalesce(p_operacion, ''), '[ .-]', '', 'g')); hoy date := (now() at time zone 'America/Lima')::date; begin
  select * into s from saas.payment_requests where id = p_solicitud and product_key = p_producto and account_id = saas.cuenta(p_iss, p_sub) for update;
  if not found then perform saas.regla('No encontramos esa solicitud.'); end if;
  if s.estado not in ('pendiente','en_revision') then perform saas.regla('Esta solicitud ya se resolvió.'); end if;
  if saas.parece_tarjeta(op) then perform saas.regla('Eso parece un número de tarjeta. Escribe solo el número de operación del pago.'); end if;
  if op !~ '^[A-Z0-9]{4,20}$' or op !~ '[0-9]' then perform saas.regla('Revisa el número de operación: entre 4 y 20 letras o números.'); end if;
  if p_fecha is null or p_fecha > hoy or p_fecha < hoy - 90 then perform saas.regla('Revisa la fecha del pago: no puede ser futura ni de hace más de 90 días.'); end if;
  if not exists (select 1 from saas.payment_methods where id = p_metodo and product_key = p_producto and moneda = s.moneda) then perform saas.regla('Elige el medio con el que pagaste.'); end if;
  update saas.payment_requests set estado = 'en_revision', metodo_id = p_metodo, operacion = op, fecha_pago = p_fecha, reportado = now() where id = s.id;
  insert into saas.audit_log (actor, accion, account_id, product_key, solicitud_id, detalle) values ('cliente:' || p_sub, case when s.estado = 'pendiente' then 'pago_reportado' else 'pago_corregido' end, s.account_id, p_producto, s.id, 'op ' || op || ' · ' || p_fecha || coalesce(' · antes op ' || s.operacion || ' · ' || s.fecha_pago, '')); end $$;

create function public.saas_desistir(p_iss text, p_sub text, p_producto text, p_solicitud uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s saas.payment_requests; begin
  update saas.payment_requests set estado = 'desistido', decidido = now() where id = p_solicitud and product_key = p_producto and account_id = saas.cuenta(p_iss, p_sub) and estado in ('pendiente','en_revision') returning * into s;
  if not found then perform saas.regla('Esta solicitud ya se resolvió.'); end if;
  insert into saas.audit_log (actor, accion, account_id, product_key, solicitud_id) values ('cliente:' || p_sub, 'pago_desistido', s.account_id, p_producto, s.id); end $$;

-- cancelar: nada se cobra solo, así que solo deja de pedir la renovación. Conserva el tiempo pagado.
create function public.saas_no_renovar(p_iss text, p_sub text, p_producto text) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid := saas.cuenta(p_iss, p_sub); begin
  perform 1 from saas.accounts where id = c for update;
  update saas.license_periods set no_renueva = now() where no_renueva is null and hasta > now() and solicitud_id = (select solicitud_id from saas.license_periods where account_id = c and product_key = p_producto and anulado is null order by hasta desc limit 1);
  if not found then perform saas.regla('No tienes un plan vigente que cancelar.'); end if;
  insert into saas.audit_log (actor, accion, account_id, product_key) values ('cliente:' || p_sub, 'no_renueva', c, p_producto); end $$;

-- todo filtrado por la cuenta de quien pregunta. Los datos de pago solo se muestran con una solicitud abierta.
create function public.saas_mis_pagos(p_iss text, p_sub text, p_producto text) returns jsonb language sql stable security definer set search_path = '' as $$
  with s as (select r.*, m.tipo, l.desde, l.hasta from saas.payment_requests r left join saas.payment_methods m on m.id = r.metodo_id left join saas.license_periods l on l.solicitud_id = r.id where r.account_id = saas.cuenta(p_iss, p_sub) and r.product_key = p_producto)
  select jsonb_build_object(
    'solicitudes', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'codigo', codigo, 'periodo', periodo, 'moneda', moneda, 'importe', importe, 'estado', estado, 'metodo', metodo_id, 'tipo', tipo, 'operacion', operacion, 'fecha_pago', fecha_pago, 'motivo', motivo, 'creado', creado, 'desde', desde, 'hasta', hasta) order by creado desc) from (select * from s order by creado desc limit 50) t), '[]'),
    'metodos', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'tipo', m.tipo, 'titular', m.titular, 'banco', m.banco, 'numero', m.numero, 'cci', m.cci) order by m.tipo desc, m.creado) from saas.payment_methods m
      where m.product_key = p_producto and m.activo and m.moneda = (select moneda from s where estado in ('pendiente','en_revision'))), '[]')) $$;

-- ---------- propietario: cada función lo comprueba otra vez en la base ----------
create function public.saas_admin_ver(p_iss text, p_sub text, p_producto text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform saas.exige_propietario(p_iss, p_sub, p_producto);
  return (with s as (select r.id, r.codigo, r.correo, r.periodo, r.moneda, r.importe, r.estado, r.operacion, r.fecha_pago, r.reportado, r.motivo, r.decidido, r.creado, r.version, r.metodo_id as metodo, m.tipo, m.banco, l.hasta,
      r.operacion is not null and exists (select 1 from saas.payment_requests o where o.id <> r.id and o.operacion = r.operacion and o.estado in ('en_revision','aprobado','anulado')) as repetida,
      l.solicitud_id is not null and l.anulado is null and not exists (select 1 from saas.license_periods z where z.account_id = l.account_id and z.product_key = l.product_key and z.anulado is null and z.hasta > l.hasta) as anulable
    from saas.payment_requests r left join saas.payment_methods m on m.id = r.metodo_id left join saas.license_periods l on l.solicitud_id = r.id where r.product_key = p_producto)
  select jsonb_build_object(
    'revision', coalesce((select jsonb_agg(to_jsonb(t) order by t.reportado) from (select * from s where estado = 'en_revision' order by reportado limit 200) t), '[]'),
    'pendientes', coalesce((select jsonb_agg(to_jsonb(t) order by t.creado desc) from (select * from s where estado = 'pendiente' order by creado desc limit 100) t), '[]'),
    'historial', coalesce((select jsonb_agg(to_jsonb(t) order by t.decidido desc) from (select * from s where estado in ('aprobado','rechazado','anulado') order by decidido desc limit 100) t), '[]'),
    'clientes', coalesce((select jsonb_agg(to_jsonb(t) order by t.periodo_fin) from (select e.estado, e.periodo, e.periodo_fin, (select r.correo from saas.payment_requests r where r.account_id = e.account_id and r.product_key = p_producto order by r.creado desc limit 1) as correo from saas.entitlements e where e.product_key = p_producto and e.manual order by e.total desc, e.periodo_fin limit 500) t), '[]'),
    'planes', coalesce((select jsonb_agg(jsonb_build_object('periodo', periodo, 'moneda', moneda, 'importe', importe) order by periodo desc) from saas.plans where product_key = p_producto and activo), '[]'),
    'metodos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'tipo', tipo, 'titular', titular, 'banco', banco, 'numero', numero, 'cci', cci, 'moneda', moneda) order by tipo desc, creado) from saas.payment_methods where product_key = p_producto and activo), '[]'),
    'gracia', (select gracia_dias from saas.products where key = p_producto),
    'auditoria', coalesce((select jsonb_agg(to_jsonb(t) order by t.id desc) from (select a.id, a.fecha, split_part(a.actor, ':', 1) as quien, a.accion, a.detalle, r.codigo from saas.audit_log a left join saas.payment_requests r on r.id = a.solicitud_id where a.product_key = p_producto order by a.id desc limit 100) t), '[]'))); end $$;

create function public.saas_admin_plan(p_iss text, p_sub text, p_producto text, p_periodo text, p_moneda text, p_importe numeric, p_activo boolean) returns void language plpgsql security definer set search_path = '' as $$
declare quien text := saas.exige_propietario(p_iss, p_sub, p_producto); v saas.plans; begin
  perform 1 from saas.products where key = p_producto for update;
  if p_periodo is null or p_periodo not in ('mensual','anual') then perform saas.regla('Elige mensual o anual.'); end if;
  if p_activo and (p_importe is null or p_importe <= 0 or p_moneda is null or p_moneda not in ('PEN','USD')) then perform saas.regla('Revisa el precio y la moneda.'); end if;
  select * into v from saas.plans where product_key = p_producto and periodo = p_periodo and activo;
  if p_activo and found and v.importe = p_importe and v.moneda = p_moneda then return; end if;
  update saas.plans set activo = false where id = v.id;
  if p_activo then insert into saas.plans (product_key, periodo, moneda, importe, activo) values (p_producto, p_periodo, p_moneda, p_importe, true); end if;
  insert into saas.audit_log (actor, accion, product_key, detalle) values (quien, case when p_activo then 'precio_cambiado' else 'plan_retirado' end, p_producto, p_periodo || coalesce(' · antes ' || v.moneda || ' ' || v.importe, '') || case when p_activo then ' · ahora ' || p_moneda || ' ' || p_importe else '' end); end $$;

create function public.saas_admin_metodo(p_iss text, p_sub text, p_producto text, p_id uuid, p_tipo text, p_titular text, p_banco text, p_numero text, p_cci text, p_moneda text, p_activo boolean) returns void language plpgsql security definer set search_path = '' as $$
declare quien text := saas.exige_propietario(p_iss, p_sub, p_producto); n text := regexp_replace(coalesce(p_numero, ''), '[ .-]', '', 'g'); c text := nullif(regexp_replace(coalesce(p_cci, ''), '[ .-]', '', 'g'), ''); v saas.payment_methods; begin
  if p_activo then
    if coalesce(p_titular, '') = '' then perform saas.regla('Escribe el nombre del titular.'); end if;
    if p_tipo in ('yape','plin') then if n !~ '^9[0-9]{8}$' then perform saas.regla('El celular debe tener 9 dígitos y empezar con 9.'); end if; p_banco := null; c := null; p_moneda := 'PEN';
    elsif p_tipo = 'transferencia' then
      if coalesce(p_banco, '') = '' then perform saas.regla('Escribe el banco.'); end if;
      if saas.parece_tarjeta(n, 15) and length(n) <= 16 then perform saas.regla('Eso parece un número de tarjeta. Escribe el número de cuenta.'); end if;
      if n !~ '^[0-9]{8,20}$' then perform saas.regla('Revisa el número de cuenta.'); end if;
      if c is not null and c !~ '^[0-9]{20}$' then perform saas.regla('El CCI tiene 20 dígitos.'); end if;
      if p_moneda is null or p_moneda not in ('PEN','USD') then perform saas.regla('Elige la moneda.'); end if;
    else perform saas.regla('Elige Yape, Plin o transferencia.'); end if;
    if saas.parece_tarjeta(p_titular) or saas.parece_tarjeta(p_banco) then perform saas.regla('No escribas números de tarjeta.'); end if;
  end if;
  if p_id is not null then update saas.payment_methods set activo = false where id = p_id and product_key = p_producto and activo returning * into v; if not found then perform saas.regla('Ese medio de pago ya cambió. Actualiza la pantalla.'); end if; end if;
  if p_activo then insert into saas.payment_methods (product_key, tipo, titular, banco, numero, cci, moneda) values (p_producto, p_tipo, p_titular, p_banco, n, c, p_moneda); elsif p_id is null then perform saas.regla('Elige un medio de pago.'); end if;
  insert into saas.audit_log (actor, accion, product_key, detalle) values (quien, case when p_id is null then 'medio_agregado' when p_activo then 'medio_cambiado' else 'medio_retirado' end, p_producto, concat_ws(' · ', case when v.id is not null then 'antes ' || v.tipo || ' …' || right(v.numero, 4) end, case when p_activo then 'ahora ' || p_tipo || ' …' || right(n, 4) end)); end $$;

create function public.saas_admin_gracia(p_iss text, p_sub text, p_producto text, p_dias int) returns void language plpgsql security definer set search_path = '' as $$
declare quien text := saas.exige_propietario(p_iss, p_sub, p_producto); v int; begin
  if p_dias is null or p_dias not between 0 and 60 then perform saas.regla('Entre 0 y 60 días.'); end if;
  select gracia_dias into v from saas.products where key = p_producto for update; if v = p_dias then return; end if;
  update saas.products set gracia_dias = p_dias where key = p_producto;
  insert into saas.audit_log (actor, accion, product_key, detalle) values (quien, 'gracia_cambiada', p_producto, v || ' → ' || p_dias || ' días'); end $$;

-- cuándo empieza un plan nuevo (004 lo aplaza al final de la transición)
create function saas.inicio_plan(p_cuenta uuid, p_producto text) returns timestamptz language sql stable set search_path = '' as $$ select now() $$;

-- ÚNICO lugar donde nace un acceso pagado a mano. p_importe es lo que el propietario vio entrar en su cuenta.
-- p_version, p_operacion, p_fecha y p_metodo son lo que tenía en pantalla. Se comparan con la fila ya bloqueada: si el cliente cambió algo, no se decide nada.
-- Dos decisiones a la vez se ponen en fila (for update) y la segunda encuentra la solicitud resuelta; además, solicitud_id es clave primaria de license_periods.
create function public.saas_admin_decidir(p_iss text, p_sub text, p_producto text, p_solicitud uuid, p_accion text, p_version int, p_operacion text, p_fecha date, p_metodo uuid, p_importe numeric, p_motivo text) returns void language plpgsql security definer set search_path = '' as $$
declare quien text := saas.exige_propietario(p_iss, p_sub, p_producto); s saas.payment_requests; u saas.license_periods; n int; d timestamptz; begin
  perform 1 from saas.accounts where id = (select account_id from saas.payment_requests where id = p_solicitud and product_key = p_producto) for update;   -- una decisión a la vez por cuenta
  select * into s from saas.payment_requests where id = p_solicitud and product_key = p_producto for update;
  if not found then perform saas.regla('No encontramos esa solicitud.'); end if;
  if p_accion is null or p_accion not in ('aprobar','rechazar','anular') then perform saas.regla('Acción desconocida.'); end if;
  if (p_accion = 'anular' and s.estado = 'aprobado' or p_accion <> 'anular' and s.estado in ('pendiente','en_revision'))   -- si ya se resolvió, se dice eso más abajo
    and (p_version, p_operacion, p_fecha, p_metodo) is distinct from (s.version, s.operacion, s.fecha_pago, s.metodo_id) then raise exception 'la solicitud cambió' using errcode = 'P0412'; end if;
  if p_accion in ('rechazar','anular') and (coalesce(p_motivo, '') = '' or saas.parece_tarjeta(p_motivo)) then perform saas.regla('Escribe el motivo, sin números de tarjeta. El cliente lo verá.'); end if;
  select * into u from saas.license_periods where account_id = s.account_id and product_key = p_producto and anulado is null order by hasta desc limit 1;

  if p_accion = 'aprobar' then
    if s.estado = 'pendiente' then perform saas.regla('El cliente todavía no registró su pago.'); elsif s.estado <> 'en_revision' then perform saas.regla('Esta solicitud ya se resolvió.'); end if;
    if p_importe is distinct from s.importe then perform saas.regla('El importe recibido no coincide con el del plan. No se activó nada.'); end if;
    perform pg_advisory_xact_lock(hashtextextended('op|' || p_producto || '|' || s.operacion, 0));
    if exists (select 1 from saas.payment_requests r join saas.payment_methods m on m.id = r.metodo_id where r.estado = 'aprobado' and r.operacion = s.operacion and r.fecha_pago = s.fecha_pago and m.tipo = (select tipo from saas.payment_methods where id = s.metodo_id)) then perform saas.regla('Ese número de operación ya se usó en otro pago aprobado.'); end if;
    n := case s.periodo when 'anual' then 12 else 1 end;
    if u.hasta > now() then u.meses := u.meses + n; d := u.hasta;              -- renovó antes de vencer: se suma al final
    else d := saas.inicio_plan(s.account_id, p_producto); u.ancla := d; u.meses := n; end if;
    insert into saas.license_periods (solicitud_id, account_id, product_key, periodo, ancla, meses, desde, hasta) values (s.id, s.account_id, p_producto, s.periodo, u.ancla, u.meses, d, u.ancla + make_interval(months => u.meses));
    update saas.payment_requests set estado = 'aprobado', decidido = now() where id = s.id;
  elsif p_accion = 'rechazar' then
    if s.estado not in ('pendiente','en_revision') then perform saas.regla('Esta solicitud ya se resolvió.'); end if;
    update saas.payment_requests set estado = 'rechazado', decidido = now(), motivo = p_motivo where id = s.id;
  else
    if s.estado <> 'aprobado' then perform saas.regla('Solo se anula un pago aprobado.'); end if;
    if u.solicitud_id is distinct from s.id then perform saas.regla('Anula primero la renovación más reciente de este cliente.'); end if;
    update saas.license_periods set anulado = now() where solicitud_id = s.id;
    update saas.payment_requests set estado = 'anulado', decidido = now(), motivo = p_motivo where id = s.id;
  end if;
  insert into saas.audit_log (actor, accion, account_id, product_key, solicitud_id, detalle) values (quien, case p_accion when 'aprobar' then 'pago_aprobado' when 'rechazar' then 'pago_rechazado' else 'pago_anulado' end, s.account_id, p_producto, s.id,
    concat_ws(' · ', s.moneda || ' ' || s.importe, 'op ' || s.operacion, s.fecha_pago, 'versión ' || p_version, (select 'hasta ' || (hasta at time zone 'America/Lima')::date from saas.license_periods where solicitud_id = s.id), p_motivo)); end $$;

-- Solo desde el editor SQL del panel (rol postgres).
create function saas.nombrar_propietario(p_iss text, p_sub text, p_productos text[], p_actor text) returns void language plpgsql set search_path = '' as $$
declare k text; begin foreach k in array p_productos loop
  insert into saas.owners (product_key, issuer, subject) values (k, p_iss, p_sub) on conflict (product_key) do update set issuer = excluded.issuer, subject = excluded.subject, creado = now();
  insert into saas.audit_log (actor, accion, product_key, detalle) values (p_actor, 'propietario_nombrado', k, p_sub); end loop; end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as s, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'public' and p.proname like 'saas\_%') or n.nspname = 'saas' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.s);
    if f.nspname = 'public' then execute format('grant execute on function %s to service_role', f.s); end if;
  end loop; end $$;
commit;
