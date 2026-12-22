@echo off
chcp 65001 >nul
title Rubaiya Self-Service Local LAN Hub
echo.
echo Starting Rubaiya Self-Service Local Wi-Fi Hub...
node "%~dp0server.mjs"
pause
