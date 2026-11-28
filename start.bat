@echo off
cd /d "%~dp0"
if not exist "UX\foreign-flow-lab\build\index.html" (
    echo React build missing. Run the frontend build in README.md first.
    pause
    exit /b 1
)
if exist ".venv\Scripts\python.exe" (
    .venv\Scripts\python.exe -c "import dotenv, ssi_sdk; from zoneinfo import ZoneInfo; ZoneInfo('Asia/Ho_Chi_Minh')" >nul 2>&1
    if not errorlevel 1 (
        .venv\Scripts\python.exe collector\live.py --port 3000 --lazy-stream
        pause
        exit /b
    )
)
where node >nul 2>&1
if errorlevel 1 (
    echo Set up the Python environment or install Node.js as described in README.md.
    pause
    exit /b 1
)
node serve.mjs
pause
