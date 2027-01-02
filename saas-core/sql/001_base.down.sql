-- Revierte 001. BORRA suscripciones, pagos y auditoría: exportar el esquema saas antes si ya hubo ventas.
begin;
drop function public.saas_licencia(text,text,text), public.saas_planes(text), public.saas_iniciar(text,text,text,uuid,text), public.saas_abiertas(text,text,text), public.saas_evento(text,text,text), public.saas_evento_fin(text,text,text),
  public.saas_aplicar_suscripcion(text,text,text,text,numeric,text,timestamptz), public.saas_aplicar_pago(text,text,text,text,numeric,text,timestamptz,timestamptz);
drop schema saas cascade;
commit;
