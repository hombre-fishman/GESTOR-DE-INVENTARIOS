# Publicación y autenticación de PROSTOCK

Solo para `hombre-fishman/GESTOR-DE-INVENTARIOS`, proyecto Supabase `xxfgmsrsgnqlzwsbsjjv`.

## Preparar GitHub Pages
El propietario debe abrir Settings > Pages > Build and deployment > Deploy from a branch. Para revisar la versión de trabajo, seleccionar `mejoras-prostock` y `/(root)`. Guardar. La URL prevista es https://hombre-fishman.github.io/GESTOR-DE-INVENTARIOS/. No se considera publicada hasta comprobar el despliegue. No fusionar main hasta aprobar las pruebas.

## Supabase Auth remoto (configuración manual)
En Authentication > URL Configuration configurar Site URL con la URL de Pages y añadir la URL exacta https://hombre-fishman.github.io/GESTOR-DE-INVENTARIOS/recuperar.html como Redirect URL. Para desarrollo, añadir exclusivamente las URLs locales que se utilicen (http://127.0.0.1:3000/recuperar.html y/o http://127.0.0.1:8000/recuperar.html). No utilizar comodines abiertos. Mantener la plantilla de invitación/recuperación con ConfirmationURL y verificar el flujo implícito antes de publicar.

En Authentication > Providers / configuración de registro, desactivar altas públicas. La migración ya impide que los registros no aprovisionados tengan perfil operativo. Los dos perfiles existentes permanecen. La Edge Function invita empleados exclusivamente previa autorización de un administrador; no se permite promocionar usuarios desde la interfaz. Para agregar un administrador, usar el proceso administrativo de Supabase previa aprobación. No incluir service_role en código del navegador. Configurar SMTP propio y comprobar límites/entrega de correo antes de invitar usuarios reales.

## Pruebas pendientes de aceptación
- Acceder con administrador y empleado, confirmar que Usuarios no está disponible para empleado.
- Invitar un correo de prueba autorizado y establecer contraseña desde el enlace.
- Recuperar contraseña con cuenta de prueba y revisar la redirección.
- Confirmar que usuarios sin perfil no acceden al inventario.
- Probar modo oscuro, teclado, contraste y flujos de ventas desde navegador.

## Caché y actualizaciones de recursos
Las páginas index.html y recuperar.html referencian cada CSS y JS local con un parámetro `?v=` basado en el contenido del archivo. El enlace principal de PROSTOCK no cambia. Cuando se editen archivos de css/ o js/, ejecutar `npm run version:assets` desde la raíz antes de confirmar cambios; incluir los HTML actualizados. `npm test` verifica que las versiones correspondan con los archivos actuales y falla si están desactualizadas. No se necesita instalar dependencias para estas comprobaciones. GitHub Pages debe completar el nuevo despliegue; una pestaña que siga abierta con el HTML anterior debe recargarse una vez. No se modifica Supabase ni se almacenan credenciales en los parámetros de versión.
