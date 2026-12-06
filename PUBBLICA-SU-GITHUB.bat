@echo off
chcp 65001 >nul
title Relazioni Perizia - Salva il codice su GitHub
cd /d "%~dp0"
echo.
echo ================================================
echo   Salvataggio del codice su GitHub
echo ================================================
echo.
where git >nul 2>&1
if errorlevel 1 (
  echo [X] Git non installato: scaricalo da https://git-scm.com
  pause
  exit /b 1
)

if not exist ".git" (
  echo Prima volta: collego la cartella al repository...
  git init
  git branch -M main
)
git remote get-url origin >nul 2>&1
if errorlevel 1 git remote add origin https://github.com/ServiziDc/relazioni-perizia.git

set /p MSG=Descrizione delle modifiche [aggiornamento]: 
if "%MSG%"=="" set MSG=aggiornamento

git add -A
git commit -m "%MSG%"

echo.
echo Invio a GitHub...
git push -u origin main
if not errorlevel 1 goto fine

echo.
echo ------------------------------------------------
echo  Il repository online contiene file diversi da
echo  quelli di questa cartella, quindi Git si e'
echo  fermato per non cancellare niente per sbaglio.
echo ------------------------------------------------
echo.
echo  1 = tengo la versione di QUESTO computer
echo      (sovrascrive quella online: usa questa se
echo       il lavoro buono e' qui)
echo  2 = scarico prima quella online e la unisco
echo  3 = non faccio niente
echo.
set /p SCELTA=Scegli 1, 2 o 3 [1]: 
if "%SCELTA%"=="3" goto fine
if "%SCELTA%"=="2" goto unisci

echo.
echo Sovrascrivo la versione online con questa...
git push --force -u origin main
if errorlevel 1 goto errore
goto fine

:unisci
echo.
echo Scarico e unisco la versione online...
git pull --no-rebase --allow-unrelated-histories origin main
if errorlevel 1 (
  echo.
  echo [!] Ci sono file in conflitto: vanno sistemati a mano.
  echo     Se non sai come fare, rilancia e scegli 1.
  pause
  exit /b 1
)
git push -u origin main
if errorlevel 1 goto errore

:fine
echo.
echo ================================================
echo   Fatto - https://github.com/ServiziDc/relazioni-perizia
echo ================================================
echo.
pause
exit /b 0

:errore
echo.
echo [X] Invio non riuscito: leggi i messaggi qui sopra.
echo.
pause
exit /b 1
