-- Ventas con carrito y cancelación de ventas. Sin eliminar registros.
alter table public.ventas add column cancelada_at timestamptz, add column cancelada_por uuid references auth.users(id) on delete set null;
create function prostock_private.registrar_venta_multiple(p_items jsonb,p_cliente_id bigint,p_metodo text,p_solicitud uuid) returns bigint
language plpgsql security definer set search_path='' as $$
declare v_usuario uuid:=auth.uid(); v_id bigint; v_total numeric(12,2):=0; item record; v_precio numeric; v_stock integer;
begin
 if v_usuario is null or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false' or not exists(select 1 from public.perfiles where id=v_usuario and rol in ('ADMIN','EMPLEADO')) then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 if p_solicitud is null or p_metodo is null or p_metodo not in ('EFECTIVO','TARJETA','TRANSFERENCIA','OTRO') then raise exception 'Datos de venta inválidos'; end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'Carrito inválido'; end if;
 if jsonb_array_length(p_items) not between 1 and 100 then raise exception 'El carrito debe contener de 1 a 100 productos'; end if;
 if exists(select 1 from jsonb_to_recordset(p_items) as i(producto_id bigint,cantidad integer) where i.producto_id is null or i.cantidad is null or i.cantidad<=0) then raise exception 'Cantidad o producto inválido'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_solicitud::text,0));
 select id into v_id from public.ventas where solicitud_id=p_solicitud and usuario_id=v_usuario;
 if found then return v_id; end if;
 if p_cliente_id is not null and not exists(select 1 from public.clientes where id=p_cliente_id and activo) then raise exception 'Cliente inválido'; end if;
 insert into public.ventas(cliente_id,usuario_id,total,metodo_pago,estado,solicitud_id) values(p_cliente_id,v_usuario,0,p_metodo,'COMPLETADA',p_solicitud) returning id into v_id;
 for item in select i.producto_id,sum(i.cantidad)::integer as cantidad from jsonb_to_recordset(p_items) as i(producto_id bigint,cantidad integer) group by i.producto_id order by i.producto_id loop
  select precio_venta,stock into v_precio,v_stock from public.productos where id=item.producto_id and activo for update;
  if not found then raise exception 'Producto no disponible'; end if;
  if v_stock<item.cantidad then raise exception 'Stock insuficiente'; end if;
  insert into public.detalle_ventas(venta_id,producto_id,cantidad,precio_unitario,subtotal) values(v_id,item.producto_id,item.cantidad,v_precio,v_precio*item.cantidad);
  perform prostock_private.registrar_movimiento(item.producto_id,'SALIDA',item.cantidad,'Venta #'||v_id,null);
  v_total:=v_total+v_precio*item.cantidad;
 end loop;
 update public.ventas set total=v_total where id=v_id;
 return v_id;
end; $$;
create function prostock_private.cancelar_venta(p_venta_id bigint) returns bigint
language plpgsql security definer set search_path='' as $$
declare v_usuario uuid:=auth.uid(); v_estado text; item record;
begin
 if v_usuario is null or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false' or not exists(select 1 from public.perfiles where id=v_usuario and rol='ADMIN') then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 select estado into v_estado from public.ventas where id=p_venta_id for update;
 if not found then raise exception 'Venta inexistente'; end if;
 if v_estado='CANCELADA' then return p_venta_id; end if;
 if v_estado<>'COMPLETADA' then raise exception 'Solo se cancelan ventas completadas'; end if;
 if not exists(select 1 from public.detalle_ventas where venta_id=p_venta_id) then raise exception 'Venta sin detalle'; end if;
 for item in select producto_id,sum(cantidad)::integer as cantidad from public.detalle_ventas where venta_id=p_venta_id group by producto_id order by producto_id loop
  -- También devolver al inventario si el producto fue dado de baja.
  update public.productos set stock=stock+item.cantidad,updated_at=now() where id=item.producto_id;
  if not found then raise exception 'Producto inexistente'; end if;
  insert into public.movimientos_inventario(producto_id,tipo,cantidad,motivo,usuario_id) values(item.producto_id,'ENTRADA',item.cantidad,'Cancelación venta #'||p_venta_id,v_usuario);
 end loop;
 update public.ventas set estado='CANCELADA',cancelada_at=now(),cancelada_por=v_usuario where id=p_venta_id;
 return p_venta_id;
end; $$;
create function public.registrar_venta_multiple(p_items jsonb,p_cliente_id bigint,p_metodo text,p_solicitud uuid) returns bigint language sql security invoker set search_path='' as $$ select prostock_private.registrar_venta_multiple(p_items,p_cliente_id,p_metodo,p_solicitud); $$;
create function public.cancelar_venta(p_venta_id bigint) returns bigint language sql security invoker set search_path='' as $$ select prostock_private.cancelar_venta(p_venta_id); $$;
revoke execute on function public.registrar_venta_multiple(jsonb,bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.registrar_venta_multiple(jsonb,bigint,text,uuid) to authenticated;
revoke execute on function public.cancelar_venta(bigint) from public,anon,authenticated;
grant execute on function public.cancelar_venta(bigint) to authenticated;
revoke execute on function prostock_private.registrar_venta_multiple(jsonb,bigint,text,uuid) from public,anon,authenticated;
grant execute on function prostock_private.registrar_venta_multiple(jsonb,bigint,text,uuid) to authenticated;
revoke execute on function prostock_private.cancelar_venta(bigint) from public,anon,authenticated;
grant execute on function prostock_private.cancelar_venta(bigint) to authenticated;
