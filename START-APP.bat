@echo off
cd /d "%~dp0"
title MCCIA app
node scripts\start-production.mjs
echo.
pause
