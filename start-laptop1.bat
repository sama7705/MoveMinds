@echo off
rem MoveMinds on Laptop 1 (demo database). Opens three windows: backend, AR link, frontend.
setlocal
cd /d "%~dp0backend"
set "PY=python"
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
if not defined MOVEMIND_DB set "MOVEMIND_DB=%~dp0backend\data\demo.db"
set "PYTHONIOENCODING=utf-8"
if not exist "%MOVEMIND_DB%" "%PY%" -m tools.init_db --demo
start "MoveMinds backend (this laptop only)" cmd /k ""%PY%" -m uvicorn app.main:app --host 127.0.0.1 --port 8000"
start "MoveMinds AR link (Laptop 2 connects here)" cmd /k ""%PY%" -m uvicorn app.ar_link:app --host 0.0.0.0 --port 8010"
cd /d "%~dp0frontend"
start "MoveMinds frontend" cmd /k "npm run dev"
echo.
echo MoveMinds:  http://localhost:5173  (Chrome or Edge on this laptop)
echo.
echo Server address to type in the AR app on Laptop 2 (use the Wi-Fi one):
powershell -NoProfile -Command "Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | ForEach-Object { '  ' + $_.InterfaceAlias + ':  http://' + $_.IPv4Address[0].IPAddress + ':8010' }"
echo.
echo If Windows asks about the firewall, allow access for the network type you are on.
pause
