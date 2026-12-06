@echo off
chcp 65001 >nul
title Relazioni Perizia - Pubblica una nuova versione
cd /d "%~dp0"
echo.
echo ================================================
echo   RELAZIONI PERIZIA - pubblica una nuova versione
echo ================================================
echo.
echo Alza il numero di versione, compila l'installer,
echo lo pubblica nelle release di GitHub e salva il codice.
echo La release esce gia' pubblicata: i computer dello studio
echo la vedono subito e si aggiornano da soli.
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [X] Node.js non installato: scaricalo da https://nodejs.org
  pause
  exit /b 1
)

if "%GH_TOKEN%"=="" (
  echo [!] Manca il token GitHub. Serve una volta sola:
  echo     https://github.com/settings/tokens  con il permesso "repo"
  echo.
  set /p GH_TOKEN=Token GitHub: 
  if "%GH_TOKEN%"=="" (
    echo [X] Nessun token inserito, mi fermo.
    pause
    exit /b 1
  )
  setx GH_TOKEN "%GH_TOKEN%" >nul
)

echo [1/6] Chiudo il programma se e' aperto...
taskkill /im "Relazioni Perizia.exe" /f >nul 2>&1

echo [2/6] Tipo di aggiornamento:
echo        1 = correzione di un errore   ^(1.6.0 -^> 1.6.1^)
echo        2 = nuova funzione            ^(1.6.0 -^> 1.7.0^)
set /p TIPO=Scegli 1 o 2 [1]: 
if "%TIPO%"=="2" (set SALTO=minor) else (set SALTO=patch)
call npm version %SALTO% --no-git-tag-version
if errorlevel 1 goto errore
for /f "delims=" %%v in ('node -p "require('./package.json').version"') do set VER=%%v
echo       Nuova versione: %VER%

echo [3/6] Allineo il workflow di GitHub ^(compilazione solo su richiesta^)...
if not exist ".github\workflows" mkdir ".github\workflows"
> ".github\workflows\release.yml" echo name: Build Windows su richiesta
>> ".github\workflows\release.yml" echo.
>> ".github\workflows\release.yml" echo on:
>> ".github\workflows\release.yml" echo   workflow_dispatch:
>> ".github\workflows\release.yml" echo.
>> ".github\workflows\release.yml" echo jobs:
>> ".github\workflows\release.yml" echo   windows:
>> ".github\workflows\release.yml" echo     runs-on: windows-latest
>> ".github\workflows\release.yml" echo     permissions:
>> ".github\workflows\release.yml" echo       contents: write
>> ".github\workflows\release.yml" echo     steps:
>> ".github\workflows\release.yml" echo       - uses: actions/checkout@v4
>> ".github\workflows\release.yml" echo       - uses: actions/setup-node@v4
>> ".github\workflows\release.yml" echo         with:
>> ".github\workflows\release.yml" echo           node-version: 20
>> ".github\workflows\release.yml" echo       - run: npm install
>> ".github\workflows\release.yml" echo       - name: Build e pubblica la release
>> ".github\workflows\release.yml" echo         env:
>> ".github\workflows\release.yml" echo           GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
>> ".github\workflows\release.yml" echo         run: npx electron-builder --win --publish always

if not exist "node_modules\electron-builder" (
  echo [4/6] Installo le dipendenze...
  call npm install
  if errorlevel 1 goto errore
) else (
  echo [4/6] Dipendenze gia' presenti.
)

echo [5/6] Compilo e pubblico la versione %VER%...
call npx electron-builder --win --publish always
if errorlevel 1 goto errore

echo [6/6] Salvo il codice su GitHub...
git add -A
git commit -m "Versione %VER%"
git push -u origin main
if not errorlevel 1 goto fine

echo.
echo  Il codice online e' diverso da quello di questa cartella.
echo  1 = tengo la versione di QUESTO computer ^(consigliato^)
echo  2 = lascio stare, il codice lo sistemo dopo
set /p SCELTA=Scegli 1 o 2 [1]: 
if "%SCELTA%"=="2" goto fine
git push --force -u origin main

:fine
echo.
echo ================================================
echo   Versione %VER% pubblicata
echo ================================================
echo   https://github.com/ServiziDc/relazioni-perizia/releases
echo.
echo   Il programma installato la trovera' al prossimo avvio.
echo.
pause
exit /b 0

:errore
echo.
echo [X] Pubblicazione non riuscita: leggi i messaggi qui sopra.
echo.
pause
exit /b 1
