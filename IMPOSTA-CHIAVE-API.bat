@echo off
chcp 65001 >nul
title Relazioni Perizia - Imposta la chiave API
echo.
echo ================================================
echo   Chiave API Anthropic per Relazioni Perizia
echo ================================================
echo.
echo La chiave viene salvata fra le variabili d'ambiente
echo di questo utente di Windows. Il programma la trova
echo da solo al primo avvio, senza doverla ribattere.
echo.
echo Non va mai scritta nei file del progetto: il codice
echo finisce su GitHub e la chiave diventerebbe pubblica.
echo.
set /p CHIAVE=Incolla la chiave (sk-ant-...): 
if "%CHIAVE%"=="" (
  echo.
  echo [X] Nessuna chiave inserita, non ho cambiato niente.
  pause
  exit /b 1
)
setx ANTHROPIC_API_KEY "%CHIAVE%" >nul
if errorlevel 1 (
  echo [X] Salvataggio non riuscito.
  pause
  exit /b 1
)
echo.
echo Fatto. Chiudi e riapri il programma perche' la veda.
echo.
pause
