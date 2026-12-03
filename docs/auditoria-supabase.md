# Auditoría inicial de Supabase — PROSTOCK

Proyecto esperado: `xxfgmsrsgnqlzwsbsjjv`. No ejecutar contra Lombana Therapy ni Plaza Tezontle.

## Estado
La revisión se basa en las migraciones del repositorio, no en el estado de la base remota.
El acceso administrativo al proyecto remoto está pendiente. No se han ejecutado cambios SQL.

## Hallazgos del esquema versionado
- Las políticas de productos, categorías y proveedores permiten escrituras a cualquier usuario autenticado.
- La política de actualización de perfiles permite editar la fila propia sin limitar la columna `rol`. Deben restringirse los privilegios de columna y comprobarse las políticas efectivas.
- `registrar_movimiento` comprueba sesión, bloquea el producto y valida existencias, pero no comprueba que el usuario tenga un perfil autorizado.
- Las inserciones directas en ventas y detalle_ventas no garantizan que la venta y la actualización de inventario se realicen en una misma transacción.
- Los módulos de escritura del frontend continúan pendientes. No se deben habilitar hasta verificar las políticas y reglas de negocio.

## Verificación remota pendiente (solo lectura)
En SQL Editor del proyecto correcto, ejecutar por separado las consultas siguientes. No incluyen datos personales ni cambios de esquema.

```sql
select c.relname as tabla, c.relrowsecurity as rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','p')
order by c.relname;

select tablename, policyname, roles, cmd, qual, with_check
from pg_policies where schemaname = 'public'
order by tablename, policyname;

select table_name, grantee, privilege_type
from information_schema.table_privileges
where table_schema = 'public' and grantee in ('anon','authenticated','PUBLIC')
order by table_name, grantee, privilege_type;

select table_name, column_name, grantee, privilege_type
from information_schema.column_privileges
where table_schema = 'public' and table_name in ('perfiles','productos')
  and grantee in ('anon','authenticated','PUBLIC')
order by table_name, column_name, grantee, privilege_type;

select p.proname, pg_get_function_identity_arguments(p.oid) as argumentos,
       p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_ejecuta,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as autenticado_ejecuta
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('registrar_movimiento','crear_perfil_usuario');
```

## Criterios de aceptación de la siguiente fase
1. Confirmar esquema real y migraciones aplicadas; respaldar antes de cambios.
2. Confirmar el administrador inicial y el alcance de los empleados; impedir la autopromoción.
3. Comprobar con cuentas de prueba que un usuario sin sesión no consulta datos y un empleado no realiza escrituras de administrador.
4. Validar que movimientos y ventas respetan existencias y son atómicos.
5. Revisar Security Advisor y verificar que no se exponen credenciales privilegiadas.
6. No fusionar a main hasta validar operaciones y errores.

Referencias: https://supabase.com/docs/guides/database/postgres/row-level-security y https://supabase.com/docs/guides/api/securing-your-api.
