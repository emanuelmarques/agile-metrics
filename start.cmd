@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 or newer is required: https://nodejs.org
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installing, this happens once...
  call npm ci
  if errorlevel 1 goto :failed
)

rem Rebuilding takes a moment and keeps the screens in step with the code.
call npx --no-install vite build packages/web --logLevel warn
if errorlevel 1 goto :failed

node packages\server\src\index.ts --open
if errorlevel 1 goto :failed
exit /b 0

:failed
echo.
echo agile-metrics could not start. The messages above say why.
pause
exit /b 1
