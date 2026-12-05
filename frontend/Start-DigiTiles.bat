@echo off
setlocal
title DigiTiles - local preview
cd /d "%~dp0"

echo.
echo  ==========================================
echo   DigiTiles frontend - local preview
echo  ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo  Node.js was not found. Install the LTS version from https://nodejs.org
  echo  then run this file again.
  start "" "https://nodejs.org/en/download"
  pause
  exit /b 1
)

node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 18 ? 0 : 1)"
if errorlevel 1 (
  echo  Node.js 18.18 or newer is required. You have:
  node -v
  pause
  exit /b 1
)

if not exist ".env.local" (
  echo  Creating .env.local from .env.example ...
  copy /y ".env.example" ".env.local" >nul
)

if not exist "node_modules" (
  echo  Installing dependencies - first run only, this can take a few minutes ...
  call npm install
  if errorlevel 1 (
    echo  npm install failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

set PORT=3000
echo.
echo  Starting the dev server on http://localhost:%PORT% ...
echo  The browser opens automatically once the server is ready.
echo  Close this window or press Ctrl+C to stop.
echo.
echo  Demo logins (password: demo1234):
echo    customer@digitiles.test   partner@digitiles.test   pro@digitiles.test
echo    multi@digitiles.test      admin@digitiles.test (admin: /bn/admin/login, code 123456)
echo.

rem Open the browser once the port answers (runs in the background).
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "$u='http://localhost:%PORT%/bn'; for($i=0;$i -lt 120;$i++){ try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 $u | Out-Null; Start-Process $u; break } catch { Start-Sleep -Seconds 1 } }"

call npm run dev
pause
