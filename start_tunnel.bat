@echo off
title BusySync Public URL Tunnel (Cloudflare)
cd /d "%~dp0"

echo ========================================================
echo   BusySync Public Internet Tunnel (via Cloudflare)
echo ========================================================
echo.

set "CF_EXE=%~dp0backend\bin\cloudflared.exe"
if not exist "%CF_EXE%" (
    if exist "%~dp0bin\cloudflared.exe" (
        set "CF_EXE=%~dp0bin\cloudflared.exe"
    ) else if exist "%~dp0cloudflared.exe" (
        set "CF_EXE=%~dp0cloudflared.exe"
    ) else (
        if not exist "%~dp0backend\bin" mkdir "%~dp0backend\bin"
        echo [1/2] Downloading Cloudflare Tunnel client...
        curl -sL -o "%~dp0backend\bin\cloudflared.exe" https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
        if %ERRORLEVEL% NEQ 0 (
            echo ❌ Failed to download cloudflared.exe. Please check your internet.
            pause
            exit /b 1
        )
        set "CF_EXE=%~dp0bin\cloudflared.exe"
        echo ✔ Download complete.
    )
) else (
    echo ✔ Cloudflare Tunnel client found.
)

echo.
echo [2/2] Starting secure tunnel to local port 3001...
echo.
echo ========================================================
echo   IMPORTANT: Look for the URL ending in ".trycloudflare.com"
echo   Type that exact URL into your browser or passbook link.
echo ========================================================
echo.

"%CF_EXE%" tunnel --url http://localhost:3001

pause
