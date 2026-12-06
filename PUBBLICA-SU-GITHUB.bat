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
  git remote add origin https://github.com/ServiziDc/relazioni-perizia.git
  echo.
  echo [!] Il repository ServiziDc/relazioni-perizia deve esistere su GitHub.
  echo     Se non c'e', creane uno vuoto con quel nome e rilancia questo file.
  echo.
)
set /p MSG=Descrizione delle modifiche [aggiornamento]: 
if "%MSG%"=="" set MSG=aggiornamento
git add -A
git commit -m "%MSG%"
git push -u origin main
echo.
echo Fatto.
pause
