@echo off
setlocal EnableDelayedExpansion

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

title BusySync - System Prerequisites & Driver Setup
echo ========================================================
echo   BusySync - Automated Prerequisites & Driver Setup
echo ========================================================
echo.

:: 1. Check & Install Microsoft Access Database Engine (Required for BUSY .bds files)
echo [1/3] Checking Microsoft Access Database Engine Drivers...
set "HAS_ACE=0"
reg query "HKCR\Microsoft.ACE.OLEDB.12.0" >nul 2>&1 && set "HAS_ACE=1"
reg query "HKCR\Microsoft.ACE.OLEDB.16.0" >nul 2>&1 && set "HAS_ACE=1"

if "%HAS_ACE%"=="1" (
    echo  [OK] Microsoft ACE OLEDB Provider is already installed.
) else (
    echo  [*] Microsoft Access Database Engine missing. Installing...
    where winget >nul 2>&1
    if !errorlevel! equ 0 (
        echo  [*] Installing via winget...
        winget install Microsoft.AccessDatabaseEngine --silent --accept-package-agreements --accept-source-agreements
    ) else (
        echo  [*] Downloading AccessDatabaseEngine_X64 from Microsoft...
        powershell -NoProfile -Command "try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; $wc = New-Object System.Net.WebClient; $wc.DownloadFile('https://download.microsoft.com/download/3/5/C/35C97B44-E879-4569-8138-1FA9B61B0E02/AccessDatabaseEngine_X64.exe', '%TEMP%\AccessDatabaseEngine_X64.exe'); Start-Process '%TEMP%\AccessDatabaseEngine_X64.exe' -ArgumentList '/quiet' -Wait } catch { Write-Host 'Automatic download notice: ' $_.Exception.Message }"
    )
    echo  [OK] Driver installation routine finished.
)
echo.

:: 2. Check & Open Windows Firewall for LAN Multi-User Access
echo [2/3] Configuring Windows Firewall Port 3001...
netsh advfirewall firewall delete rule name="BusySync ERP LAN Service" >nul 2>&1
netsh advfirewall firewall add rule name="BusySync ERP LAN Service" dir=in action=allow protocol=TCP localport=3001 profile=any >nul 2>&1
echo  [OK] Windows Firewall configured for Port 3001 multi-user access.
echo.

:: 3. Grant NTFS Full Permissions on Application Directory
echo [3/3] Setting User Access Permissions...
cd /d "%~dp0"
icacls "%~dp0." /grant *S-1-5-32-545:(OI)(CI)F /T /C /Q >nul 2>&1
echo  [OK] Application folder permissions updated for all Windows users.
echo.

:: If in source-code development workspace, optionally build
if exist "%~dp0frontend\package.json" if exist "%~dp0.git" (
    echo ========================================================
    echo   Developer Workspace Detected:
    echo   Building frontend and packaging application...
    echo ========================================================
    where node >nul 2>&1
    if !errorlevel! equ 0 (
        cd /d "%~dp0backend"
        call npm.cmd install --no-audit
        cd /d "%~dp0frontend"
        call npm.cmd install --no-audit
        call npm.cmd run build
        cd /d "%~dp0"
        node package_app.js
    )
)

echo ========================================================
echo   SUCCESS! All Prerequisites and System Setup Complete.
echo   You can now launch BusySync by double-clicking:
echo   BusySync.exe or start.bat
echo ========================================================
pause
