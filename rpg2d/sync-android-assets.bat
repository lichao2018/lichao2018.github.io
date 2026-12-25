@echo off
setlocal

cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0sync-android-assets.ps1"

if errorlevel 1 (
    echo.
    echo Sync failed.
    pause
    exit /b 1
)

echo.
echo Sync finished.
pause
