@echo off
:: =======================================================================
::  BusySync ERP Suite - Windows Background Service & Auto-Start Installer
::  Installs BusySync 24/7 background watchdog service via Windows Task Scheduler
:: =======================================================================
setlocal EnableDelayedExpansion

title BusySync - 24/7 Background Service Installer
echo =======================================================================
echo   BusySync ERP Suite - 24/7 Background Service Installer
echo =======================================================================
echo.

:: Check for Administrative Privileges
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [!] Requesting Administrative Privileges...
    powershell -Command "Start-Process cmd -ArgumentList '/c \"%~dpnx0\"' -Verb RunAs"
    exit /b
)

set "APP_DIR=%~dp0"
set "APP_DIR=%APP_DIR:~0,-1%"
set "EXE_PATH=%APP_DIR%\BusySync.exe"

if not exist "%EXE_PATH%" (
    echo [ERROR] BusySync.exe was not found at: %EXE_PATH%
    pause
    exit /b 1
)

echo [*] Target Directory: %APP_DIR%
echo [*] Supervisor Executable: %EXE_PATH%
echo.

echo [1/3] Configuring Windows Firewall Port 3001 for Multi-User LAN Access...
netsh advfirewall firewall delete rule name="BusySync ERP LAN Service" >nul 2>&1
netsh advfirewall firewall add rule name="BusySync ERP LAN Service" dir=in action=allow protocol=TCP localport=3001 profile=any >nul 2>&1
if %errorlevel% equ 0 (
    echo  [OK] Firewall Rule Configured (Port 3001 Allow).
) else (
    echo  [!] Note: Firewall configuration returned non-zero code.
)

echo.
echo [2/3] Cleaning legacy service tasks to prevent port & session conflicts...
schtasks /Delete /TN "BusySync_24x7_Supervisor" /F >nul 2>&1

echo.
echo [3/3] Registering User-Logon Background Supervisor (Runs on user login with elevated rights)...
schtasks /Delete /TN "BusySync_Logon_Supervisor" /F >nul 2>&1
powershell -NoProfile -ExecutionPolicy Bypass -Command "$action = New-ScheduledTaskAction -Execute '%EXE_PATH%' -Argument '--tray'; $trigger = New-ScheduledTaskTrigger -AtLogOn; Register-ScheduledTask -TaskName 'BusySync_Logon_Supervisor' -Action $action -Trigger $trigger -RunLevel Highest -Force" >nul 2>&1
if %errorlevel% neq 0 (
    schtasks /Create /TN "BusySync_Logon_Supervisor" /TR "\"\"\"%EXE_PATH%\"\" --tray\"" /SC ONLOGON /RL HIGHEST /F >nul 2>&1
)

:: Also verify Startup shortcut in Startup folder as fail-safe fallback
set "STARTUP_FOLDER=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
if exist "%STARTUP_FOLDER%" (
    echo @echo off > "%STARTUP_FOLDER%\BusySync_Start.bat"
    echo cd /d "%APP_DIR%" >> "%STARTUP_FOLDER%\BusySync_Start.bat"
    echo start "" "%EXE_PATH%" --tray >> "%STARTUP_FOLDER%\BusySync_Start.bat"
    echo  [OK] Startup fallback link created in %STARTUP_FOLDER%
)

echo.
echo =======================================================================
echo   SUCCESS: BusySync 24/7 Background Service Registered!
echo   - Runs automatically when Windows logs in.
echo   - Seamless access to mapped network drives and system tray.
echo   - 24/7 WhatsApp Interactive Bot & Background Sync.
echo   - Self-recovering on crash via watchdog.js supervisor.
echo =======================================================================
echo.
pause
