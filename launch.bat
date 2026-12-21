@echo off
title Project Hub
cd /d "%~dp0"

echo Starting Project Hub on http://127.0.0.1:3847 ...
echo.

if not exist "node_modules" (
  echo Installing Project Hub dependencies...
  call npm install
)

if not exist "dist\index.html" (
  echo Building Project Hub interface...
  call npm run build
)

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://127.0.0.1:3847"
node server\index.js
pause
