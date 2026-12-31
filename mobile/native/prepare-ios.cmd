@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul || goto missing
echo Preparing isolated demo. No upload or build will run.
node prepare-simulator.cjs
if errorlevel 1 goto missing
echo Open the printed folder in PowerShell. See README.md for the free quota checks.
pause
exit /b 0
:missing
echo Check Node.js 24, available space and the project files.
pause
exit /b 1
