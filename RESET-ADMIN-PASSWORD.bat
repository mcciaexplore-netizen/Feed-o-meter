@echo off
cd /d "%~dp0"
title MCCIA app - reset an admin password
node node_modules\tsx\dist\cli.mjs scripts\admin-password.ts %*
echo.
pause
