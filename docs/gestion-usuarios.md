# Gestión de usuarios de PROSTOCK

La interfaz incorpora búsqueda por nombre o correo, filtros de rol y estado, fecha de registro y último acceso. El botón de alta de productos se oculta salvo para ADMIN.

## Despliegue

En el proyecto xxfgmsrsgnqlzwsbsjjv se aplicó la migración registrada por Supabase 20261203045303_prostock_suspension_empleados. La Edge Function prostock-users se desplegó en su versión 2 con validación explícita del usuario y del rol ADMIN. Se conserva verify_jwt=false del despliegue anterior: la función valida el bearer mediante Auth getUser antes de realizar acciones.

La suspensión cambia el rol EMPLEADO a SUSPENDIDO; la reactivación lo restaura a EMPLEADO. Las operaciones condicionales no afectan administradores. El perfil, ventas y movimientos se conservan. Las políticas RLS y RPC consultan el rol actual en la base de datos. Una sesión suspendida pierde acceso a los datos de negocio aunque conserve un JWT anterior. El frontend revisa el rol durante las actualizaciones y cada 20 segundos mientras la pestaña está visible, limpia los datos y solicita cierre de sesión si el acceso se revoca. La suspensión no elimina la cuenta ni revoca por sí sola todos los JWT; el perfil propio sigue consultable por su política. Tampoco borra copias de datos descargadas previamente. No se cambió SMTP.

## Validaciones

Se ejecutó una prueba SQL transaccional revertida: perfil suspendido, ocho tablas de negocio sin filas visibles, cuatro RPC de inventario/ventas rechazadas con 42501, cambio de rol propio rechazado y reactivación con acceso a productos. Tras rollback: un ADMIN, dos EMPLEADO y cero SUSPENDIDO. Se añadió prueba de navegador con datos simulados para filtros, visibilidad y limpieza de sesión. Falta validar el flujo autenticado de la nueva Edge Function desde cuentas de prueba reales y confirmar el resultado de GitHub Actions. Las pruebas SQL no verifican la entrega de correo ni sustituyen la prueba del endpoint.

Security Advisor mantiene la advertencia de protección contra contraseñas filtradas desactivada. No se cambió esa configuración.
