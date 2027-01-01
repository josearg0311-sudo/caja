begin;
drop trigger caja_exige_plan on public.caja_datos;
drop function saas.caja_exige_plan();
commit;
