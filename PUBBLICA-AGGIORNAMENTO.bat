@echo off
chcp 65001 >nul
title Relazioni Perizia - Pubblica aggiornamento su GitHub
cd /d "%~dp0"
echo.
echo ================================================
echo   RELAZIONI PERIZIA - pubblica aggiornamento
echo ================================================
echo.
echo Questo file alza la versione, costruisce l'installer
echo e lo carica nelle release di ServiziDc/relazioni-perizia,
echo cosi' i computer dello studio si aggiornano da soli.
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [X] Node.js non installato: scaricalo da https://nodejs.org
  pause
  exit /b 1
)

if "%GH_TOKEN%"=="" (
  echo [!] Manca il token GitHub.
  echo     Serve una volta sola: crea un token su
  echo     https://github.com/settings/tokens  ^(permesso "repo"^)
  echo     poi incollalo qui sotto.
  echo.
  set /p GH_TOKEN=Token GitHub: 
  if "%GH_TOKEN%"=="" (
    echo [X] Nessun token inserito, mi fermo.
    pause
    exit /b 1
  )
  echo.
  echo     Lo salvo per le prossime volte...
  setx GH_TOKEN "%GH_TOKEN%" >nul
)

echo [1/6] Chiusura del programma se risulta aperto...
taskkill /im "Relazioni Perizia.exe" /f >nul 2>&1

echo [2/6] Tipo di aggiornamento:
echo        1 = correzione di un errore   ^(1.2.0 -^> 1.2.1^)
echo        2 = nuova funzione            ^(1.2.0 -^> 1.3.0^)
set /p TIPO=Scegli 1 o 2 [1]: 
if "%TIPO%"=="2" (set SALTO=minor) else (set SALTO=patch)
call npm version %SALTO% --no-git-tag-version
if errorlevel 1 goto errore
for /f "delims=" %%v in ('node -p "require('./package.json').version"') do set VER=%%v
echo       Nuova versione: %VER%

if not exist "node_modules\electron-builder" (
  echo [3/6] Installazione delle dipendenze...
  call npm install
  if errorlevel 1 goto errore
) else (
  echo [3/6] Dipendenze gia' presenti.
)

echo [4/6] Costruzione e caricamento su GitHub...
call npx electron-builder --win --publish always
if errorlevel 1 goto errore

echo [5/6] Salvataggio del codice sul repository...
git add -A
git commit -m "Versione %VER%"
git tag v%VER%
git push
git push --tags

echo [6/6] Fatto.
echo.
echo ================================================
echo   Versione %VER% pubblicata
echo ================================================
echo   Vai su https://github.com/ServiziDc/relazioni-perizia/releases
echo   e controlla che la release sia da "Draft" a pubblicata.
echo.
pause
exit /b 0

:errore
echo.
echo [X] Pubblicazione non riuscita: leggi i messaggi di errore qui sopra.
echo.
pause
exit /b 1
