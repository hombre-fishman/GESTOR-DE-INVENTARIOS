# Gestión de usuarios de PROSTOCK

La interfaz incorpora búsqueda por nombre o correo, filtros de rol y estado, fecha de registro y último acceso. El botón de alta de productos se oculta salvo para ADMIN. El servicio anterior sigue siendo compatible: no se inventan estados ni fechas y las acciones de suspensión no se muestran sin la capacidad devuelta por el servidor.

## Despliegue coordinado pendiente de autorización

La función prostock-users actualizada de GitHub NO debe desplegarse antes de adaptar la restricción de perfiles en Supabase (proyecto xxfgmsrsgnqlzwsbsjjv). Actualmente perfiles_rol_check solo permite ADMIN y EMPLEADO.

Propuesta de DDL para revisión (todavía no aplicada; no es una migración generada):

```sql
alter table public.perfiles drop constraint perfiles_rol_check;
alter table public.perfiles add constraint perfiles_rol_check
  check (rol in ('ADMIN','EMPLEADO','SUSPENDIDO'));
```

Las políticas y las funciones privadas consultadas permiten operaciones de negocio exclusivamente a ADMIN/EMPLEADO o ADMIN. La suspensión conservaría el perfil, ventas y movimientos, y retiraría los permisos de negocio en las siguientes solicitudes, aun con un JWT anterior. No equivale a revocar el JWT ni a borrar la cuenta. El perfil propio sigue visible conforme a su política actual. No se habilitará suspensión de administradores. Antes de desplegar, comprobar todas las políticas, RPC y concesiones aplicables; probar suspensión y reactivación bajo transacción revertida con una cuenta de prueba, comprobar la bitácora y el cierre de sesión/limpieza de datos en el navegador al perder el rol. No modificar cuentas reales durante pruebas automáticas.

Después de aprobar y aplicar la migración, desplegar la Edge Function prostock-users conservando su autenticación explícita y comprobar su versión y respuesta. La consulta administrativa usa Auth Admin solo en el servidor. La clave service_role nunca se entrega al navegador. Verificar que un empleado no pueda listar ni cambiar usuarios, que un administrador no pueda suspender administradores, y que un empleado suspendido no pueda consultar ni modificar datos de negocio ni ejecutar RPC de inventario/ventas. Confirmar que una reactivación restaura el acceso. Conservar las configuraciones SMTP, GitHub Pages y los demás proyectos.

Las pruebas del navegador simulan respuestas; no prueban todavía los permisos del nuevo endpoint en producción.
