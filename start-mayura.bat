@echo off
rem Starts MAYURA WORKS on this computer. Close this window to stop it.
title MAYURA WORKS
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this file again.
  pause
  exit /b 1
)

if not exist "node_modules\next" (
  echo Installing packages. This happens once and takes a few minutes.
  call npm install
  if errorlevel 1 (
    echo The packages did not install. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

rem Opens the browser as soon as the website answers.
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 300;$i++){try{Invoke-WebRequest -UseBasicParsing http://localhost:3000/robots.txt -TimeoutSec 2 | Out-Null; Start-Process http://localhost:3000; break}catch{Start-Sleep 1}}"

findstr /b /c:"NEXT_PUBLIC_SUPABASE_URL=http" .env.local >nul 2>nul
if not errorlevel 1 (
  echo Using the Supabase project in .env.local
  call npm run build
  if errorlevel 1 (
    pause
    exit /b 1
  )
  call npm start
) else (
  echo No Supabase project in .env.local yet, so this uses a private database on this computer.
  call npm run local -- --fast
)
pause
