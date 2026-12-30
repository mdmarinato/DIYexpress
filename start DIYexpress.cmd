@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title DIYexpress 3.9.0
if /I "%~1"=="--verify" goto verify
if /I "%~1"=="--verificar" goto verify
where node >nul 2>&1
if errorlevel 1 goto offline
node -e "process.exit(parseInt(process.versions.node)>=20?0:1)"
if errorlevel 1 goto offline
if not exist "src\node_modules\playwright-core\package.json" goto offline
if /I "%~1"=="--origin" goto host
if /I "%~1"=="--port" goto host
if not "%~1"=="" (
  node "src\cart.cjs" "%~f1"
  goto end
)
:host
node "src\mobile-host.cjs" %*
set "DX_EXIT=%ERRORLEVEL%"
if not "%DX_EXIT%"=="0" pause
exit /b %DX_EXIT%
:verify
where node >nul 2>&1
if errorlevel 1 exit /b 1
node -e "if(parseInt(process.versions.node)<20)process.exit(1);require('./src/server.cjs');require('./src/mobile-host.cjs');require('./src/optimizer.js');require('./src/circuit.js');require('./src/kit.js');require('./src/agent.cjs');require('./src/visual-service.cjs');require('./src/visual-evidence.cjs');require('./src/visual-triage.cjs')"
if errorlevel 1 exit /b 1
echo DIYexpress: launcher and dependencies verified.
exit /b 0
:offline
echo Node.js 20+ or dependencies missing. Opening offline dashboard.
start "" "%~dp0Dashboard.html"
:end
endlocal
