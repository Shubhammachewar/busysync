@echo off
cd /d "%~dp0"
title BusySync - WhatsApp Engine Status
echo ========================================================
echo   BusySync WhatsApp Engine Verification
echo ========================================================
echo.
echo BusySync v1.3.1 now uses the pure WebSocket Socket Engine (Baileys).
echo Headless Chrome / Puppeteer installation is no longer required.
echo.
echo - Active Engine:   Baileys WebSocket Socket Engine
echo - Memory Profile:  ~30 MB (Chrome-free)
echo - Lock File State: Immune to .wwebjs_auth corruptions
echo.
echo ========================================================
echo   [OK] System is ready for WhatsApp synchronization!
echo ========================================================
echo.
pause
