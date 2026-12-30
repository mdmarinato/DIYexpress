@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title DIYexpress - Install optional local tools
where node >nul 2>&1 || goto missing
where npm >nul 2>&1 || goto missing
echo DIYexpress optional engines - no paid API account required.
echo The regular dashboard works without these engines.
echo Installation uses your internet connection once to download pinned packages and verified assets.
echo.
echo 1. OCR and barcode decoding (recommended first)
echo 2. Local vision model (experimental, larger download and disk use)
echo 3. Official MCP SDK adapter
echo 4. Install all optional engines
echo Q. Quit
set /p "choice=Choose 1, 2, 3, 4 or Q:"
if /I "%choice%"=="Q" exit /b 0
if "%choice%"=="1" goto onlyocr
if "%choice%"=="2" goto onlyvision
if "%choice%"=="3" goto onlymcp
if "%choice%"=="4" goto all
goto invalid
:onlyocr
call :ocr
if errorlevel 1 goto failed
goto done
:onlyvision
call :vision
if errorlevel 1 goto failed
goto done
:onlymcp
call :mcp
if errorlevel 1 goto failed
goto done
:all
call :ocr
if errorlevel 1 goto failed
call :vision
if errorlevel 1 goto failed
call :mcp
if errorlevel 1 goto failed
goto done
:ocr
call npm ci --prefix visual-tools --ignore-scripts
if errorlevel 1 exit /b 1
node visual-tools/prepare-assets.cjs
exit /b %errorlevel%
:vision
call npm ci --prefix vision-tools --ignore-scripts
if errorlevel 1 exit /b 1
node vision-tools/setup-model.cjs --download-model
if errorlevel 1 exit /b 1
node vision-tools/setup-model.cjs --verify
exit /b %errorlevel%
:mcp
call npm ci --prefix mcp-sdk --omit=dev --ignore-scripts
exit /b %errorlevel%
:done
echo Optional installation completed. Open start DIYexpress.cmd.
pause
exit /b 0
:missing
echo Node.js and npm are required. Use Node 22 or 24 LTS.
goto failed
:invalid
echo Invalid choice.
:failed
echo Optional installation did not complete. The base dashboard is unchanged.
pause
exit /b 1
