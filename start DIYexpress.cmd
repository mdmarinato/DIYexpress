@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0" || exit /b 1
title DIYexpress 4.0.2
where node >nul 2>&1 || goto offline
if not exist "src\launcher.cjs" goto offline
node "src\launcher.cjs" %*
set "DX_EXIT=%ERRORLEVEL%"
if "%DX_EXIT%"=="20" goto offline
if /i "%~1"=="--verify" exit /b %DX_EXIT%
if /i "%~1"=="--verificar" exit /b %DX_EXIT%
if not "%DX_EXIT%"=="0" pause
exit /b %DX_EXIT%

:offline
if /i "%~1"=="--test-phone" goto checkfailed
if /i "%~1"=="--check-offers" goto checkfailed
echo.
echo   DIYexpress  ^|  Offline dashboard
echo   Extract the full ZIP and install Node.js 20+ to run searches.
echo.
if /i "%~1"=="--verify" exit /b 1
if /i "%~1"=="--verificar" exit /b 1
if not exist "Dashboard.html" (
  echo   Dashboard.html is missing. Extract the complete ZIP again.
  pause
  exit /b 1
)
start "" "%~dp0Dashboard.html"
exit /b %ERRORLEVEL%

:checkfailed
echo   DIYexpress  ^|  Check unavailable. Extract the complete ZIP and install Node.js 20+.
exit /b 1
