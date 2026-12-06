@echo off
chcp 65001 >nul
title Relazioni Perizia - Costruzione installer Windows
cd /d "%~dp0"
echo.
echo ================================================
echo   RELAZIONI PERIZIA - costruzione installer
echo ================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [X] Node.js non risulta installato su questo computer.
  echo     Scaricalo da https://nodejs.org ^(versione LTS^), installalo
  echo     e poi rilancia questo file.
  echo.
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do set NODEV=%%v
echo [1/4] Node.js trovato: %NODEV%

echo [2/4] Chiusura del programma se risulta aperto...
taskkill /im "Relazioni Perizia.exe" /f >nul 2>&1

if not exist "node_modules\electron-builder" (
  echo [3/4] Installazione delle dipendenze: solo la prima volta, qualche minuto...
  call npm install
  if errorlevel 1 goto errore
) else (
  echo [3/4] Dipendenze gia' presenti.
)

echo [4/4] Costruzione dell'installer, un paio di minuti...
call npx electron-builder --win --publish never
if errorlevel 1 goto errore

echo.
echo ================================================
echo   FATTO - installer pronto nella cartella dist
echo ================================================
echo.
dir /b dist\*.exe
echo.
start "" "%cd%\dist"
pause
exit /b 0

:errore
echo.
echo [X] Costruzione non riuscita: leggi i messaggi di errore qui sopra.
echo.
pause
exit /b 1
