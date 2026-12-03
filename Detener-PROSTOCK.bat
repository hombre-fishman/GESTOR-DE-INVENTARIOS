@echo off
setlocal
cd /d "%~dp0"
title PROSTOCK - Detener
docker compose -p prostock down
if errorlevel 1 (
 echo No se pudo detener PROSTOCK. Comprueba Docker Desktop.
 pause
 exit /b 1
)
echo PROSTOCK detenido. No se modifico la base de datos remota.
pause
exit /b 0
