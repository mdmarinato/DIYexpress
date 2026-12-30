@echo off
setlocal
cd /d "%~dp0"
echo DIYexpress optional visual tools
echo This downloads pinned OCR and barcode dependencies from npm.
echo Runtime visual inference is local. The normal app does not require these tools.
where npm >nul 2>&1
if errorlevel 1 (
  echo Node.js 20 or newer and npm are required.
  pause
  exit /b 1
)
call npm ci --ignore-scripts --no-audit --no-fund
if errorlevel 1 (
  echo Optional dependency installation failed.
  pause
  exit /b 1
)
node prepare-assets.cjs
if errorlevel 1 (
  echo Optional asset preparation failed.
  pause
  exit /b 1
)
echo Optional visual tools installed and pinned assets verified.
pause
