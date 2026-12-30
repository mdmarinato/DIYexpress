@echo off
setlocal
cd /d "%~dp0"
rem Compatibility shortcut: the same desktop/mobile supervisor.
call "start DIYexpress.cmd" %*
exit /b %errorlevel%
