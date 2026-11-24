@echo off
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
    .venv\Scripts\python.exe -c "import dotenv, ssi_sdk; from zoneinfo import ZoneInfo; ZoneInfo('Asia/Ho_Chi_Minh')" >nul 2>&1
    if not errorlevel 1 (
        .venv\Scripts\python.exe collector\live.py --port 3000 --lazy-stream
        pause
        exit /b
    )
)
py -m http.server 3000 --bind 127.0.0.1 --directory dist
pause
