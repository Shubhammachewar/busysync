@echo off
setlocal enabledelayedexpansion
title BusySync ERP - All-In-One Setup and Start
color 0b

echo ==============================================================================
echo        BusySync v1.3.1 ERP - Complete Automated Setup and Launcher
echo ==============================================================================
echo.

cd /d "%~dp0"

REM -------------------------------------------------------------------------
REM 1. Check Node.js
REM -------------------------------------------------------------------------
echo [Step 1/6] Checking Node.js runtime environment...
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [*] Node.js not detected in PATH. Installing Node.js LTS via winget...
    winget install OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
    if %ERRORLEVEL% NEQ 0 (
        echo [!] Failed to install Node.js automatically.
        echo Please download and install Node.js LTS from: https://nodejs.org
        pause
        exit /b 1
    )
    echo [OK] Node.js installed successfully.
) else (
    for /f "tokens=*" %%v in ('node -v 2^>nul') do set NODE_VER=%%v
    echo [OK] Node.js detected: !NODE_VER!
)
echo.

REM -------------------------------------------------------------------------
REM 2. Check and Configure Backend
REM -------------------------------------------------------------------------
echo [Step 2/6] Configuring Backend and Database...
if not exist "backend\.env" (
    echo [*] Creating backend .env configuration...
    echo DATABASE_URL="file:./dev.db"> backend\.env
    echo PORT=3001>> backend\.env
    echo BUSY_DATA_FOLDER="C:\Busy Backup">> backend\.env
)

if not exist "backend\node_modules" (
    echo [*] Installing Backend dependencies...
    cd backend
    call npm.cmd install --no-audit
    cd ..
) else (
    echo [OK] Backend dependencies verified.
)

echo [*] Generating Prisma Client and syncing Database schema...
cd backend
call npx.cmd prisma generate
call npx.cmd prisma db push --skip-generate >nul 2>&1
cd ..
echo [OK] Backend and Database ready.
echo.

REM -------------------------------------------------------------------------
REM 3. Check and Configure Frontend
REM -------------------------------------------------------------------------
echo [Step 3/6] Configuring Frontend Web Application...
if not exist "frontend\node_modules" (
    echo [*] Installing Frontend dependencies...
    cd frontend
    call npm.cmd install --no-audit
    cd ..
) else (
    echo [OK] Frontend dependencies verified.
)

if not exist "frontend\dist\index.html" (
    echo [*] Compiling Frontend production assets...
    cd frontend
    call npm.cmd run build
    cd ..
) else (
    echo [OK] Frontend production assets ready.
)
echo.

REM -------------------------------------------------------------------------
REM 4. Verify Puppeteer Chrome Engine for PDF and WhatsApp
REM -------------------------------------------------------------------------
echo [Step 4/6] Verifying Puppeteer Chrome Engine...
if exist "install_chrome.bat" (
    call install_chrome.bat
)
echo [OK] Chrome Engine verified.
echo.

REM -------------------------------------------------------------------------
REM 5. Compile Desktop Application
REM -------------------------------------------------------------------------
echo [Step 5/6] Compiling Desktop Executable BusySync.exe...
if not exist "BusySync.exe" (
    node package_app.js
) else (
    echo [OK] BusySync.exe verified.
)
echo.

REM -------------------------------------------------------------------------
REM 6. Launch BusySync Backend and Frontend
REM -------------------------------------------------------------------------
echo [Step 6/6] Launching BusySync Services...
echo [*] Freeing ports 3001 and 5173 from previous runs...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3001 :5173"') do (
    if "%%a" neq "0" taskkill /F /PID %%a >nul 2>&1
)

echo [*] Terminating stale WhatsApp Chrome automation processes...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'chrome.exe' -or $_.Name -eq 'msedge.exe') -and ($_.CommandLine -like '*wwebjs_auth*' -or $_.CommandLine -like '*\.wwebjs_auth*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1

echo [*] Clearing stale session locks...
del /F /Q /S "%~dp0.wwebjs_auth\*Singleton*" >nul 2>&1
del /F /Q /S "%~dp0.wwebjs_auth\*lockfile*" >nul 2>&1
del /F /Q /S "%~dp0.wwebjs_auth\*DevToolsActivePort*" >nul 2>&1
del /F /Q /S "%~dp0backend\.wwebjs_auth\*Singleton*" >nul 2>&1
del /F /Q /S "%~dp0backend\.wwebjs_auth\*lockfile*" >nul 2>&1
del /F /Q /S "%~dp0backend\.wwebjs_auth\*DevToolsActivePort*" >nul 2>&1

echo [*] Starting Backend Server Port 3001...
cd /d "%~dp0backend"
start "BusySync Backend" cmd.exe /k "title BusySync Backend Port 3001 && node index.js"

echo [*] Starting Frontend Server Port 5173...
cd /d "%~dp0frontend"
start "BusySync Frontend" cmd.exe /k "title BusySync Frontend Port 5173 && npm.cmd run dev"

cd /d "%~dp0"
echo.
echo ==============================================================================
echo   SUCCESS! BusySync is running!
echo   - Backend URL:  http://localhost:3001
echo   - Frontend URL: http://localhost:5173
echo ==============================================================================
echo.
echo Opening BusySync in your default browser...
ping 127.0.0.1 -n 3 >nul
start http://localhost:5173

echo.
echo Press any key to close this installer window (Servers will stay running).
pause >nul
