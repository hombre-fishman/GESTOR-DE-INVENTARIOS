-- No otorgar acceso al inventario mediante un registro público.
-- Los perfiles existentes se conservan. Las nuevas altas son aprovisionadas por el servidor tras una invitación de administrador.
create or replace function prostock_private.crear_perfil_usuario()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 return new;
end; $$;
revoke execute on function prostock_private.crear_perfil_usuario() from public,anon,authenticated;
