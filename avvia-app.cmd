@echo off
rem Avvia il gestionale economato in prova sul PC e apre il browser.
rem Doppio clic su questo file. NON chiudere la finestra nera finche' usi l'app:
rem chiudendola l'app si ferma.
cd /d "%~dp0"
if not exist node_modules (
  echo Prima installazione delle librerie, attendi...
  call npm.cmd install
)
echo Avvio in corso: il browser si apre tra pochi secondi su http://localhost:5173
rem apre il browser dopo 6 secondi, quando il server e' pronto
start "" /min cmd /c "timeout /t 6 /nobreak >nul & start http://localhost:5173"
call npm.cmd run dev -- --port 5173 --strictPort
echo.
echo L'app si e' fermata. Se vedi un errore qui sopra, copialo e mandalo a Claude.
pause
