@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title DIYexpress - Private browser access
where node >nul 2>&1 || goto missing
node "src\mobile-host.cjs" %*
if errorlevel 1 pause
exit /b
:missing
echo Node.js is required on the host computer.
pause
exit /b 1
