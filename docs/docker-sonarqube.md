# PROSTOCK — Ejecución local y calidad

Repositorio: hombre-fishman/GESTOR-DE-INVENTARIOS.
Rama de revisión: mejoras-prostock. Base remota: xxfgmsrsgnqlzwsbsjjv.

## Windows (Docker Desktop)
1. Descargar el ZIP de la rama mejoras-prostock desde GitHub y extraerlo. También se puede clonar con `git clone -b mejoras-prostock https://github.com/hombre-fishman/GESTOR-DE-INVENTARIOS.git`.
2. Abrir Docker Desktop y esperar a que el motor esté iniciado.
3. Ejecutar Iniciar-PROSTOCK.bat con doble clic. El iniciador construye el contenedor, espera su estado saludable y abre el navegador en http://127.0.0.1:8000/.
4. Usar únicamente cuentas autorizadas de PROSTOCK. Se requiere conexión a internet para el SDK/CDN y Supabase remoto.
5. Ejecutar Detener-PROSTOCK.bat para detener únicamente este proyecto.

Desde PowerShell, en la carpeta raíz:
```powershell
docker compose -p prostock up -d --build --wait
docker compose -p prostock ps
docker compose -p prostock logs --tail=50
docker compose -p prostock down
```

El puerto 8000 se publica solo en loopback. Si está ocupado, liberar el puerto o revisar la configuración de PROSTOCK; no detener otros proyectos. El contenedor Nginx sirve HTML, CSS y JS; no instala ni inicia otra base de datos, no usa claves privilegiadas ni ejecuta migraciones. Las operaciones realizadas desde la interfaz sí afectan los datos reales de PROSTOCK.

## Comprobaciones estáticas
Con Node.js 22 instalado:
```powershell
npm test
```
No hace falta instalar dependencias para estas comprobaciones. Verifican sintaxis JS, recursos HTML, controles y configuración de aislamiento. No sustituyen pruebas de navegador o de negocio.

## SonarQube
Crear un proyecto **nuevo y separado**, con clave `prostock-gestor-inventarios`. No reutilizar el proyecto SonarQube ni el token de Lombana Therapy.
Generar un token de análisis para este proyecto y usarlo exclusivamente como variable de entorno. Con SonarScanner CLI instalado y el servidor SonarQube iniciado, ejecutar en PowerShell desde la raíz:
```powershell
$env:SONAR_HOST_URL = "http://localhost:9000"
$env:SONAR_TOKEN = Read-Host "Token de analisis de PROSTOCK" -MaskInput
sonar-scanner
Remove-Item Env:SONAR_TOKEN
```
Si el servidor está en otra URL, reemplazarla. Read-Host -MaskInput requiere PowerShell 7. No guardar ni compartir el token. El informe aparecerá en el proyecto PROSTOCK del servidor SonarQube tras procesarse. La configuración analiza HTML, CSS, JS y TypeScript de funciones; el SQL se revisa mediante pruebas y auditorías de base de datos, sin asumir que la edición de SonarQube analiza PL/pgSQL.

## Publicación
La ejecución local es independiente de GitHub Pages. Ver docs/despliegue-auth.md. No fusionar main antes de completar pruebas de aceptación.
