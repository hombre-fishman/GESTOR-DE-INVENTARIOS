create index if not exists idx_movimientos_producto on public.movimientos_inventario (producto_id);
create index if not exists idx_movimientos_proveedor on public.movimientos_inventario (proveedor_id);
create index if not exists idx_movimientos_usuario on public.movimientos_inventario (usuario_id);
create index if not exists idx_productos_categoria on public.productos (categoria_id);
create index if not exists idx_productos_proveedor on public.productos (proveedor_id);
create index if not exists idx_ventas_cancelada_por on public.ventas (cancelada_por);
create index if not exists idx_movimientos_fecha on public.movimientos_inventario (created_at);
