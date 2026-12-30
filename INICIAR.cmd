@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title DIYexpress 3.0.0
if /I "%~1"=="--verificar" goto verificar
where node >nul 2>&1
if errorlevel 1 goto offline
node -e "process.exit(parseInt(process.versions.node)>=20?0:1)"
if errorlevel 1 goto offline
if not exist "src\node_modules\playwright-core\package.json" goto offline
if not "%~1"=="" (
  node "src\carrinho.cjs" "%~f1"
  goto end
)
node "src\server.cjs"
goto end
:verificar
where node >nul 2>&1
if errorlevel 1 exit /b 1
node -e "if(parseInt(process.versions.node)<20)process.exit(1);require('./src/server.cjs');require('./src/optimizer.js');require('./src/circuit.js');require('./src/kit.js')"
if errorlevel 1 exit /b 1
echo DIYexpress: inicializador e dependencias verificados.
exit /b 0
:offline
echo Node.js 20+ ou dependencias ausentes. Abrindo painel offline.
start "" "%~dp0Painel.html"
:end
endlocal
