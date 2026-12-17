@echo off
setlocal enabledelayedexpansion
title BusySync Auto-Recovery Supervisor
echo ========================================================
echo   BusySync v1.3.1 - Auto-Recovery Launcher
echo ========================================================
echo.

cd /d "%~dp0"

REM 0. Add bundled or installed Node runtime to PATH
if exist "%~dp0backend\runtime\node.exe" (
    set "PATH=%~dp0backend\runtime;%PATH%"
) else if exist "%~dp0runtime\node.exe" (
    set "PATH=%~dp0runtime;%PATH%"
)
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
if exist "%APPDATA%\npm" set "PATH=%APPDATA%\npm;%PATH%"

REM 1. Check Node.js runtime
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js is not installed or not in PATH!
    echo Please install Node.js LTS or run setup_prerequisites.bat.
    echo.
    pause
    exit /b 1
)

REM 2. Check and Create .env in backend if missing
if not exist "backend\.env" (
    echo Creating default backend .env configuration...
    echo DATABASE_URL="file:./dev.db"> backend\.env
    echo PORT=3001>> backend\.env
)

REM 3. Check Backend Dependencies & Database Sync
if not exist "backend\node_modules" (
    echo Installing backend dependencies first-time setup...
    cd backend
    call npm.cmd install --no-audit
    call npx.cmd prisma generate
    if exist "node_modules\prisma\build\index.js" (
        node node_modules\prisma\build\index.js db push --accept-data-loss --skip-generate
    ) else (
        call npx.cmd prisma db push --accept-data-loss --skip-generate
    )
    cd ..
) else (
    cd backend
    if exist "node_modules\prisma\build\index.js" (
        node node_modules\prisma\build\index.js db push --accept-data-loss --skip-generate >nul 2>&1
    ) else (
        call npx.cmd prisma db push --accept-data-loss --skip-generate >nul 2>&1
    )
    cd ..
)

REM 4. Check Frontend Dependencies (Developer Mode Only)
if exist "frontend\package.json" if exist "frontend\node_modules" (
    if not exist "frontend\node_modules" (
        echo Installing frontend dependencies first-time setup...
        cd frontend
        call npm.cmd install --no-audit
        cd ..
    )
)

REM 5. Self-Healing: Free stale port bindings and session locks before starting
echo Pre-flight Check: Freeing ports 3001, 5173, and previous runs...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3001 :5173"') do (
    if "%%a" neq "0" taskkill /F /PID %%a >nul 2>&1
)
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"name = 'node.exe'\" | Where-Object { $_.ProcessId -ne $PID -and ($_.CommandLine -like '*BusySync*' -or $_.CommandLine -like '*watchdog.js*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
powershell -NoProfile -Command "Stop-Process -Name BusySync -Force -ErrorAction SilentlyContinue" >nul 2>&1

echo Pre-flight Check: Terminating stale WhatsApp Chrome automation processes...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'chrome.exe' -or $_.Name -eq 'msedge.exe') -and ($_.CommandLine -like '*wwebjs_auth*' -or $_.CommandLine -like '*\.wwebjs_auth*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1


echo Pre-flight Check: Clearing stale session locks...
del /F /Q /S "%~dp0.wwebjs_auth\*Singleton*" >nul 2>&1
del /F /Q /S "%~dp0.wwebjs_auth\*lockfile*" >nul 2>&1
del /F /Q /S "%~dp0.wwebjs_auth\*DevToolsActivePort*" >nul 2>&1
del /F /Q /S "%~dp0backend\.wwebjs_auth\*Singleton*" >nul 2>&1
del /F /Q /S "%~dp0backend\.wwebjs_auth\*lockfile*" >nul 2>&1
del /F /Q /S "%~dp0backend\.wwebjs_auth\*DevToolsActivePort*" >nul 2>&1

echo.
echo Launching BusySync Services with Auto-Crash-Recovery Watchdog...
if exist "frontend\package.json" if exist "frontend\node_modules" (
    start "BusySync Browser Opener" powershell -NoProfile -WindowStyle Hidden -Command "$url = 'http://localhost:5173'; for ($i=0; $i -lt 60; $i++) { Start-Sleep -Milliseconds 600; try { $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 1; if ($r.StatusCode -eq 200) { Start-Sleep -Milliseconds 300; Start-Process $url; break } } catch {} }"
) else (
    start "BusySync Browser Opener" powershell -NoProfile -WindowStyle Hidden -Command "$url = 'http://localhost:3001'; for ($i=0; $i -lt 60; $i++) { Start-Sleep -Milliseconds 600; try { $r = Invoke-WebRequest -Uri 'http://localhost:3001/health' -UseBasicParsing -TimeoutSec 1; if ($r.StatusCode -eq 200) { Start-Sleep -Milliseconds 300; Start-Process $url; break } } catch {} }"
)
node watchdog.js
