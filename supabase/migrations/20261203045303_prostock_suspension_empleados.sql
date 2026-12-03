alter table public.perfiles drop constraint perfiles_rol_check;
alter table public.perfiles add constraint perfiles_rol_check check (rol in ('ADMIN','EMPLEADO','SUSPENDIDO'));
