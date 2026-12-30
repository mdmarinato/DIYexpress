@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title DIYexpress 2.0.0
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
:offline
echo Node.js 20+ ou dependencias ausentes. Abrindo painel offline.
start "" "%~dp0Painel.html"
:end
endlocal
