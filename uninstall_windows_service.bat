@echo off
:: =======================================================================
::  BusySync ERP Suite - Windows Background Service Uninstaller
:: =======================================================================
setlocal EnableDelayedExpansion

title BusySync - Remove Background Service
echo =======================================================================
echo   BusySync ERP Suite - Remove Background Service
echo =======================================================================
echo.

:: Check for Administrative Privileges
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [!] Requesting Administrative Privileges...
    powershell -Command "Start-Process cmd -ArgumentList '/c \"%~dpnx0\"' -Verb RunAs"
    exit /b
)

echo [*] Removing Scheduled Tasks...
schtasks /Delete /TN "BusySync_24x7_Supervisor" /F >nul 2>&1
schtasks /Delete /TN "BusySync_Logon_Supervisor" /F >nul 2>&1

set "STARTUP_FOLDER=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
if exist "%STARTUP_FOLDER%\BusySync_Start.bat" (
    del /f /q "%STARTUP_FOLDER%\BusySync_Start.bat" >nul 2>&1
    echo [*] Removed Startup shortcut.
)

echo [*] Removing Firewall Rule...
netsh advfirewall firewall delete rule name="BusySync ERP LAN Service" >nul 2>&1

echo.
echo =======================================================================
echo   BusySync 24/7 background tasks have been completely removed.
echo =======================================================================
echo.
pause
