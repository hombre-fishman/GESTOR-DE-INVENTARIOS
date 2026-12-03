@echo off
setlocal
cd /d "%~dp0"
title PROSTOCK - Inicio local
where docker >nul 2>&1
if errorlevel 1 (
 echo Instala Docker Desktop y vuelve a ejecutar este archivo.
 goto :error
)
docker info >nul 2>&1
if errorlevel 1 (
 echo Abre Docker Desktop y espera a que el motor este disponible.
 goto :error
)
docker compose version >nul 2>&1
if errorlevel 1 (
 echo Actualiza Docker Desktop: se necesita Docker Compose v2.
 goto :error
)
echo Iniciando exclusivamente el proyecto prostock...
docker compose -p prostock up -d --build --wait --wait-timeout 120
if errorlevel 1 (
 docker compose -p prostock logs --tail=30
 echo No se pudo iniciar PROSTOCK. Verifica si el puerto 8000 esta ocupado.
 goto :error
)
start "" "http://127.0.0.1:8000/"
echo PROSTOCK esta disponible en http://127.0.0.1:8000/
echo Para detenerlo, ejecuta Detener-PROSTOCK.bat.
pause
exit /b 0
:error
pause
exit /b 1
