@echo off
setlocal
cd /d "%~dp0"
where npm.cmd >nul 2>nul
if errorlevel 1 (
 echo Install Node.js 24 LTS and reopen this file.
 pause
 exit /b 1
)
if not exist node_modules\.bin\expo.cmd (
 call npm.cmd ci --no-fund --no-audit
 if errorlevel 1 (
  pause
  exit /b 1
 )
)
call npm.cmd start -- --lan
pause
