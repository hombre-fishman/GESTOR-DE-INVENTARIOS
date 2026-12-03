-- Venta de un producto, atómica e idempotente.
alter table public.ventas add column solicitud_id uuid unique;
create function prostock_private.registrar_venta(p_producto_id bigint,p_cantidad integer,p_cliente_id bigint,p_metodo text,p_solicitud uuid) returns bigint
language plpgsql security definer set search_path='' as $$
declare v_id bigint; v_precio numeric(10,2); v_stock integer; v_total numeric(12,2); v_usuario uuid:=auth.uid();
begin
 if v_usuario is null or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false' or not exists(select 1 from public.perfiles where id=v_usuario and rol in ('ADMIN','EMPLEADO')) then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 if p_solicitud is null or p_cantidad is null or p_cantidad<=0 or p_metodo is null or p_metodo not in ('EFECTIVO','TARJETA','TRANSFERENCIA','OTRO') then raise exception 'Datos de venta inválidos'; end if;
 -- Serializar reintentos con el mismo identificador de solicitud.
 perform pg_advisory_xact_lock(hashtextextended(p_solicitud::text,0));
 select id into v_id from public.ventas where solicitud_id=p_solicitud and usuario_id=v_usuario;
 if found then return v_id; end if;
 if p_cliente_id is not null and not exists(select 1 from public.clientes where id=p_cliente_id and activo) then raise exception 'Cliente inválido'; end if;
 select precio_venta,stock into v_precio,v_stock from public.productos where id=p_producto_id and activo for update;
 if not found then raise exception 'Producto no disponible'; end if;
 if v_stock<p_cantidad then raise exception 'Stock insuficiente'; end if;
 v_total:=v_precio*p_cantidad;
 insert into public.ventas(cliente_id,usuario_id,total,metodo_pago,estado,solicitud_id) values(p_cliente_id,v_usuario,v_total,p_metodo,'COMPLETADA',p_solicitud) returning id into v_id;
 insert into public.detalle_ventas(venta_id,producto_id,cantidad,precio_unitario,subtotal) values(v_id,p_producto_id,p_cantidad,v_precio,v_total);
 perform prostock_private.registrar_movimiento(p_producto_id,'SALIDA',p_cantidad,'Venta #'||v_id,null);
 return v_id;
end; $$;
revoke execute on function prostock_private.registrar_venta(bigint,integer,bigint,text,uuid) from public,anon,authenticated;
grant execute on function prostock_private.registrar_venta(bigint,integer,bigint,text,uuid) to authenticated;
create function public.registrar_venta(p_producto_id bigint,p_cantidad integer,p_cliente_id bigint,p_metodo text,p_solicitud uuid) returns bigint language sql security invoker set search_path='' as $$ select prostock_private.registrar_venta(p_producto_id,p_cantidad,p_cliente_id,p_metodo,p_solicitud); $$;
revoke execute on function public.registrar_venta(bigint,integer,bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.registrar_venta(bigint,integer,bigint,text,uuid) to authenticated;
