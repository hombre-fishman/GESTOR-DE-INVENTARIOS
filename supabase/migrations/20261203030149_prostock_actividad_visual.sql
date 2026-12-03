-- Bitácora de operaciones de PROSTOCK: solo lectura para el navegador.
create table public.actividad_inventario (
 id bigint generated always as identity primary key,
 created_at timestamptz not null default now(),
 entidad text not null,
 registro_id text not null,
 accion text not null,
 resumen text not null,
 usuario_id uuid
);
alter table public.actividad_inventario enable row level security;
revoke all on table public.actividad_inventario from public,anon,authenticated;
grant select on table public.actividad_inventario to authenticated;
create policy "Consultar actividad autorizada" on public.actividad_inventario for select to authenticated
using (coalesce((select auth.jwt())->>'is_anonymous','false')='false' and exists (
 select 1 from public.perfiles p where p.id=(select auth.uid()) and
 (p.rol='ADMIN' or (p.rol='EMPLEADO' and actividad_inventario.usuario_id=p.id))
));
create index actividad_inventario_fecha_idx on public.actividad_inventario(created_at desc,id desc);
create index actividad_inventario_usuario_fecha_idx on public.actividad_inventario(usuario_id,created_at desc,id desc);
create function prostock_private.registrar_actividad() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 a jsonb; b jsonb; r jsonb; evento text; etiqueta text; descripcion text;
begin
 if TG_OP<>'INSERT' then a:=to_jsonb(OLD); end if;
 if TG_OP<>'DELETE' then b:=to_jsonb(NEW); end if;
 if TG_OP='UPDATE' and a=b then return NEW; end if;
 r:=coalesce(b,a);
 evento:=case TG_OP when 'INSERT' then 'ALTA' when 'DELETE' then 'ELIMINACION' else 'EDICION' end;
 etiqueta:=case TG_TABLE_NAME when 'productos' then 'Producto' when 'categorias' then 'Categoría' when 'proveedores' then 'Proveedor' when 'clientes' then 'Cliente' when 'ventas' then 'Venta' when 'detalle_ventas' then 'Detalle de venta' when 'movimientos_inventario' then 'Movimiento' when 'perfiles' then 'Perfil' else 'Registro' end;
 descripcion:=etiqueta||' #'||(r->>'id');
 if TG_TABLE_NAME in ('productos','categorias','proveedores','clientes') then
  descripcion:=etiqueta||': '||coalesce(nullif(r->>'nombre',''), '#'||(r->>'id'));
 end if;
 if TG_OP='UPDATE' and a->>'activo' is distinct from b->>'activo' and b ? 'activo' then
  evento:=case when (b->>'activo')::boolean then 'REACTIVACION' else 'BAJA' end;
 elsif TG_TABLE_NAME='productos' and TG_OP='UPDATE' and a->>'stock' is distinct from b->>'stock' then
  evento:='CAMBIO_STOCK'; descripcion:=descripcion||' · Existencias: '||(a->>'stock')||' → '||(b->>'stock');
 elsif TG_TABLE_NAME='ventas' and TG_OP='UPDATE' and b->>'estado'='CANCELADA' and a->>'estado' is distinct from b->>'estado' then
  evento:='CANCELACION';
 elsif TG_TABLE_NAME='movimientos_inventario' and TG_OP='INSERT' then
  evento:=r->>'tipo'; descripcion:='Producto #'||(r->>'producto_id')||' · '||(r->>'cantidad')||' unidades';
 elsif TG_TABLE_NAME='detalle_ventas' then
  descripcion:='Venta #'||(r->>'venta_id')||' · Producto #'||(r->>'producto_id')||' · '||(r->>'cantidad')||' unidades';
 end if;
 insert into public.actividad_inventario(entidad,registro_id,accion,resumen,usuario_id)
 values(TG_TABLE_NAME,r->>'id',evento,left(descripcion,500),auth.uid());
 if TG_OP='DELETE' then return OLD; end if; return NEW;
end; $$;
revoke execute on function prostock_private.registrar_actividad() from public,anon,authenticated;
create trigger prostock_auditar_productos after insert or update or delete on public.productos for each row execute function prostock_private.registrar_actividad();
create trigger prostock_auditar_categorias after insert or update or delete on public.categorias for each row execute function prostock_private.registrar_actividad();
create trigger prostock_auditar_proveedores after insert or update or delete on public.proveedores for each row execute function prostock_private.registrar_actividad();
create trigger prostock_auditar_clientes after insert or update or delete on public.clientes for each row execute function prostock_private.registrar_actividad();
create trigger prostock_auditar_ventas after insert or update or delete on public.ventas for each row execute function prostock_private.registrar_actividad();
create trigger prostock_auditar_detalle_ventas after insert or update or delete on public.detalle_ventas for each row execute function prostock_private.registrar_actividad();
create trigger prostock_auditar_movimientos_inventario after insert or update or delete on public.movimientos_inventario for each row execute function prostock_private.registrar_actividad();
create trigger prostock_auditar_perfiles after insert or update or delete on public.perfiles for each row execute function prostock_private.registrar_actividad();
