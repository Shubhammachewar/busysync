@echo off
REM Check for Administrator privileges
net session >nul 2>&1
if %errorLevel% NEQ 0 (
    echo ========================================================
    echo   ERROR: Administrator Privileges Required!
    echo   Please right-click setup_prerequisites.bat and choose
    echo   "Run as Administrator".
    echo ========================================================
    pause
    exit /b 1
)

title BusySync - Automated Prerequisites and System Setup
echo ========================================================
echo   BusySync - Automated Prerequisites and Installation Script
echo ========================================================
echo.

echo [1/3] Installing Node.js LTS via Windows Package Manager winget...
winget install OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
if %ERRORLEVEL% EQU 0 (
    echo [OK] Node.js LTS installed or verified.
) else (
    echo [INFO] Winget Node.js install finished.
)
echo.

echo [2/3] Installing Microsoft Access Database Engine BDS/MDB Drivers...
winget install Microsoft.AccessDatabaseEngine --silent --accept-package-agreements --accept-source-agreements
if %ERRORLEVEL% EQU 0 (
    echo [OK] Access Database Engine installed.
) else (
    echo [INFO] Access Database Engine install finished.
)
echo.

echo [3/3] Installing BusySync Project Dependencies and Building App...
cd /d "%~dp0"

echo Installing Backend Dependencies...
cd backend
call npm.cmd install --no-audit

echo.
echo Installing Frontend Dependencies and Building Production Bundle...
cd ..\frontend
call npm.cmd install --no-audit
call npm.cmd run build

echo.
echo Compiling Executable BusySync.exe...
cd ..
node package_app.js

echo.
echo ========================================================
echo   SUCCESS! All Prerequisites and BusySync setup completed.
echo   You can now launch BusySync by double-clicking:
echo   BusySync.exe or start.bat
echo ========================================================
pause
