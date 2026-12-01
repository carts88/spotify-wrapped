@echo off
rem Double-click launcher: starts the local server and opens the app in your browser.
title Wrapped Anytime
cd /d "%~dp0"

set "URL=http://127.0.0.1:5173/"

rem Already running? Just open the browser.
netstat -ano | findstr /r /c:"127.0.0.1:5173 .*LISTENING" >nul
if not errorlevel 1 (
  start "" "%URL%"
  exit /b
)

if not exist node_modules (
  echo Installing dependencies, first run only...
  call npm install || (pause & exit /b 1)
)

echo Starting Wrapped Anytime at %URL%
echo Close this window to stop the server.
call npx vite --open
pause
