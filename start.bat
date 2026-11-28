@echo off
setlocal
pushd "%~dp0" || exit /b 1
if not exist "UX\foreign-flow-lab\build\index.html" (
    echo React build missing. Follow step 3 in README.md.
    set "server_exit=1"
    goto :finish
)
if not exist ".venv\Scripts\python.exe" goto :history
".venv\Scripts\python.exe" -B -c "import dotenv, ssi_sdk; from zoneinfo import ZoneInfo; ZoneInfo('Asia/Ho_Chi_Minh')" >nul 2>&1
if errorlevel 1 goto :history

echo Open http://127.0.0.1:3000/ and select LIVE in the navigation bar.
".venv\Scripts\python.exe" -B collector\live.py --port 3000 --lazy-stream
set "server_exit=%errorlevel%"
goto :finish

:history
where node >nul 2>&1
if errorlevel 1 (
    echo Python backend and Node.js are unavailable. Follow steps 1 and 4 in README.md.
    set "server_exit=1"
    goto :finish
)
echo Python backend unavailable. Starting in history-only mode.
echo Follow step 4 in README.md to enable integrated LIVE.
node serve.mjs
set "server_exit=%errorlevel%"

:finish
if not "%server_exit%"=="0" echo See "Xu ly loi thuong gap" in README.md.
pause
popd
exit /b %server_exit%
