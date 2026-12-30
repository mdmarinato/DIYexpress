@echo off
chcp 65001 >nul
cd /d "%~dp0src"
title DIYexpress 1.0.0
if not "%~1"=="" goto cart
:menu
echo.
echo    DIYEXPRESS   /   AUDIO DIY   /   BRL 0 - 200
echo.
echo    1   Painel e propostas
echo    2   Synth, drum e FX - base
echo    3   Kits e equipamentos de audio
echo    4   Todas as categorias
echo    5   Buscar por nome
echo    6   Guia de projetos
echo    0   Sair
echo.
echo    Carrinho: arraste plano.json sobre INICIAR.cmd
choice /c 1234560 /n /m "Escolha: "
if errorlevel 7 exit /b
if errorlevel 6 (
 start "" "..\docs\Projetos.txt"
 goto menu
)
set "opt=%errorlevel%"
if "%opt%"=="1" (
 start "" "..\Painel.html"
 goto menu
)
call :runtime
if errorlevel 1 goto end
if "%opt%"=="2" node ali.cjs --synth
if "%opt%"=="3" node ali.cjs --audio
if "%opt%"=="4" node ali.cjs
if "%opt%"=="5" node livre.cjs
goto menu
:cart
call :runtime
if errorlevel 1 goto end
node carrinho.cjs "%~f1"
:end
pause
exit /b
:runtime
node -e "process.exit(parseInt(process.versions.node)>=20?0:1)"
if errorlevel 1 (
 echo Instale o Node.js 20 ou superior em https://nodejs.org/
 exit /b 1
)
exit /b 0
