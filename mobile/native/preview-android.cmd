@echo off
setlocal
cd /d "%~dp0"
if not defined ANDROID_HOME set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
set "PATH=%ANDROID_HOME%\platform-tools;%ANDROID_HOME%\emulator;%PATH%"
set "EXPO_NO_DOTENV=1"
where npm.cmd >nul 2>nul || goto missing
where adb.exe >nul 2>nul || goto missing
adb -e shell getprop sys.boot_completed 2>nul | findstr /B "1" >nul || goto missing
adb -e reverse tcp:8081 tcp:8081 || goto missing
if not exist node_modules\.bin\expo.cmd (
 call npm.cmd ci --no-fund --no-audit
 if errorlevel 1 goto missing
)
set "EXPO_PUBLIC_TOLLAB_DEMO=1"
call npm.cmd start -- --go --android --localhost --port 8081 --clear
pause
exit /b
:missing
echo Check Node 24, Android SDK and exactly one fully booted Android Studio emulator.
pause
exit /b 1
