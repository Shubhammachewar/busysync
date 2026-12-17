@echo off
title Stopping BusySync Services
echo ========================================================
echo   Stopping BusySync Services and Cleaning Session Locks
echo ========================================================
echo.

echo Terminating active BusySync Node.js services on ports 3001 and 5173...
echo Gracefully flushing SQLite database transactions...
powershell -NoProfile -Command "try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; (Invoke-WebRequest -Uri 'http://localhost:3001/api/system/maintenance/self-repair' -Method Post -TimeoutSec 1 -UseBasicParsing) | Out-Null } catch {}" >nul 2>&1

echo Terminating BusySync desktop application and launcher...
powershell -NoProfile -Command "Stop-Process -Name BusySync -Force -ErrorAction SilentlyContinue" >nul 2>&1

echo Freeing ports 3001 and 5173...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3001,5173 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }" >nul 2>&1

echo Terminating orphan BusySync Node.js background processes...
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"name = 'node.exe'\" | Where-Object { $_.CommandLine -like '*BusySync*' -or $_.CommandLine -like '*watchdog.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1

echo Terminating active WhatsApp Chrome automation instances...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'chrome.exe' -or $_.Name -eq 'msedge.exe') -and ($_.CommandLine -like '*wwebjs_auth*' -or $_.CommandLine -like '*\.wwebjs_auth*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1

echo Clearing stale Chrome and WhatsApp session lockfiles...
del /F /Q /S "%~dp0.wwebjs_auth\*Singleton*" >nul 2>&1
del /F /Q /S "%~dp0.wwebjs_auth\*lockfile*" >nul 2>&1
del /F /Q /S "%~dp0.wwebjs_auth\*DevToolsActivePort*" >nul 2>&1
del /F /Q /S "%~dp0backend\.wwebjs_auth\*Singleton*" >nul 2>&1
del /F /Q /S "%~dp0backend\.wwebjs_auth\*lockfile*" >nul 2>&1
del /F /Q /S "%~dp0backend\.wwebjs_auth\*DevToolsActivePort*" >nul 2>&1

echo.
echo [OK] BusySync has been stopped cleanly.
ping 127.0.0.1 -n 2 >nul
