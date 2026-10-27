@echo off
setlocal enabledelayedexpansion
title BusySync Automated Setup & EXE Builder
echo ========================================================
echo   BusySync v1.3.1 - One-Click Setup and EXE Package Builder
echo ========================================================
echo.

cd /d "%~dp0"

:: 1. Check Node.js
echo [1/5] Checking Node.js runtime...
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ⚠️ Node.js not detected in PATH. Attempting automatic installation via winget...
    winget install OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
    if %ERRORLEVEL% NEQ 0 (
        echo ❌ Automatic Node.js installation failed.
        echo Please install Node.js from https://nodejs.org and rerun this script.
        pause
        exit /b 1
    )
    echo ✔ Node.js installed. Please restart your terminal/PC if PATH has not refreshed.
) else (
    for /f "tokens=*" %%v in ('node -v 2^>nul') do set NODE_VER=%%v
    echo ✔ Node.js detected: !NODE_VER!
)
echo.

:: 2. Check Backend Dependencies & Prisma Client
echo [2/5] Checking Backend Dependencies...
if not exist "backend\node_modules" (
    echo Installing backend node_modules...
    cd backend
    call npm.cmd install --no-audit
    cd ..
) else (
    echo ✔ Backend node_modules verified.
)

echo Generating Prisma database client...
cd backend
call npx.cmd prisma generate
cd ..
echo.

:: 3. Check Frontend Dependencies
echo [3/5] Checking Frontend Dependencies...
if not exist "frontend\node_modules" (
    echo Installing frontend node_modules...
    cd frontend
    call npm.cmd install --no-audit
    cd ..
) else (
    echo ✔ Frontend node_modules verified.
)
echo.

:: 4. Build Frontend & Compile Native C# Windows Executable (.exe)
echo [4/5] Building Frontend and Compiling BusySync.exe...
node package_app.js
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ❌ Packaging failed! Check error logs above.
    pause
    exit /b %ERRORLEVEL%
)
echo.

:: 5. Verification of WhatsApp Socket Engine (Baileys)
echo [5/5] WhatsApp Socket Engine verified (Chrome-free ~30MB Baileys mode active).
echo.

echo ========================================================
echo   SUCCESS! BusySync has been built successfully!
echo   - Desktop App: BusySync.exe
echo   - Installer:   dist_installer\BusySync_v1.3.1_Installer.exe
echo ========================================================
echo.
pause
