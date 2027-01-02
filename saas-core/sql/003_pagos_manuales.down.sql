-- Revierte 003. BORRA solicitudes, periodos y medios de pago: exportar el esquema saas antes si ya hubo ventas.
-- Con 002 aplicada, los clientes con plan manual dejan de poder guardar en la nube: revertir 002 primero.
begin;
drop function public.saas_solicitar(text,text,text,uuid,text), public.saas_reportar(text,text,text,uuid,uuid,text,date), public.saas_desistir(text,text,text,uuid), public.saas_no_renovar(text,text,text), public.saas_mis_pagos(text,text,text), public.saas_admin_ver(text,text,text),
  public.saas_admin_plan(text,text,text,text,text,numeric,boolean), public.saas_admin_metodo(text,text,text,uuid,text,text,text,text,text,text,boolean), public.saas_admin_gracia(text,text,text,int), public.saas_admin_decidir(text,text,text,uuid,text,int,text,date,uuid,numeric,text),
  saas.nombrar_propietario(text,text,text[],text);
-- la vista de 001, tal cual
create or replace view saas.entitlements as
select g.account_id, g.product_key, 'active'::text as estado, true as total, true as dueno, null::text as periodo, null::timestamptz as prueba_fin, null::timestamptz as periodo_fin, null::timestamptz as gracia_fin, false as cancela, 0 as orden, g.creado, false as manual
from saas.grants g join saas.accounts a on a.id = g.account_id and a.activa where g.activo
union all
select e.account_id, e.product_key, case when a.activa then e.estado else 'suspended' end, a.activa and e.estado in ('active','trialing','past_due','canceled'), false, e.periodo, e.prueba_fin, e.periodo_fin, e.gracia_fin, e.estado_proveedor = 'cancelled',
  case e.estado when 'active' then 1 when 'trialing' then 2 when 'canceled' then 3 when 'past_due' then 4 when 'suspended' then 5 when 'expired' then 6 else 7 end, e.creado, false
from saas.estado_suscripciones e join saas.accounts a on a.id = e.account_id;
drop trigger auditoria_fija on saas.audit_log;
drop function saas.auditoria_fija(), saas.cuenta(text,text), saas.exige_propietario(text,text,text), saas.regla(text), saas.parece_tarjeta(text,int), saas.inicio_plan(uuid,text);
alter table saas.audit_log drop column solicitud_id;
drop table saas.license_periods, saas.payment_requests, saas.payment_methods, saas.owners;
drop function saas.sube_version();
drop index saas.plan_activo_unico;
commit;
