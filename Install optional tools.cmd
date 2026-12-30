@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title DIYexpress - Optional local tools
where node >nul 2>&1 || goto missing
where npm >nul 2>&1 || goto missing
node -e "process.exit(parseInt(process.versions.node)>=20?0:1)"
if errorlevel 1 goto missing
node "src\install-optional.cjs"
if errorlevel 1 goto failed
exit /b 0
:missing
echo Node.js 20+ and npm are required. Use Node 22 or 24 LTS.
goto failed
:failed
echo Optional tools menu could not start. The base dashboard is unchanged.
pause
exit /b 1
