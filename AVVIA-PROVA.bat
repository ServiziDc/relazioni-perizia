@echo off
chcp 65001 >nul
title Relazioni Perizia - Avvio di prova
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo [X] Node.js non installato: scaricalo da https://nodejs.org
  pause
  exit /b 1
)
if not exist "node_modules\electron" (
  echo Installazione delle dipendenze, solo la prima volta...
  call npm install
  if errorlevel 1 (
    echo.
    echo [X] Installazione non riuscita.
    pause
    exit /b 1
  )
)
echo Avvio del programma...
call npm start
pause
