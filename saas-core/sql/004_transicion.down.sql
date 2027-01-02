-- Revierte 004. Borra la fecha del anuncio y la lista de usuarios actuales. No toca datos de CAJA.
begin;
do $$ begin if to_regproc('saas.caja_exige_plan') is not null then raise exception 'Revierte 002 primero: sin la transición, los usuarios actuales quedarían bloqueados.'; end if; end $$;
drop trigger exige_anuncio on saas.payment_requests; drop trigger exige_anuncio on saas.subscriptions;
-- las funciones de 001 y 003, tal cual
create or replace function public.saas_licencia(p_iss text, p_sub text, p_producto text) returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(r) from (select e.estado, case when e.total then 'total' else 'lectura' end as acceso, e.dueno, e.periodo, e.cancela as cancela_al_cierre, e.manual,
      extract(epoch from e.prueba_fin)::bigint as prueba_fin, extract(epoch from e.periodo_fin)::bigint as periodo_fin, extract(epoch from e.gracia_fin)::bigint as gracia_fin
    from saas.app_identities i join saas.entitlements e on e.account_id = i.account_id where i.issuer = p_iss and i.subject = p_sub and e.product_key = p_producto order by e.orden, e.creado desc limit 1) r $$;
create or replace function public.saas_planes(p_producto text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'periodo', periodo, 'moneda', moneda, 'importe', importe, 'prueba_dias', prueba_dias) order by periodo desc), '[]') from saas.plans where product_key = p_producto and activo $$;
create or replace function saas.inicio_plan(p_cuenta uuid, p_producto text) returns timestamptz language sql stable set search_path = '' as $$ select now() $$;
drop function public.saas_aviso(text), public.saas_aviso_visto(text,text,text), public.saas_reconocer(text,text,text), public.saas_admin_lanzamiento(text,text,text), public.saas_admin_anunciar(text,text,text,text), public.saas_admin_reconocer(text,text,text,uuid,boolean),
  saas.cortesia(text,text,text), saas.exige_anuncio(), saas.usuarios_caja(text);
drop table saas.launch_users, saas.launches;
commit;
