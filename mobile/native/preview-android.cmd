@echo off
setlocal
cd /d "%~dp0"
if not defined ANDROID_HOME set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
set "PATH=%ANDROID_HOME%\platform-tools;%ANDROID_HOME%\emulator;%PATH%"
where npm.cmd >nul 2>nul || goto missing
where adb.exe >nul 2>nul || goto missing
adb devices | findstr /R "^emulator-[0-9]*[ ]*.*device$" >nul || goto missing
if not exist node_modules\.bin\expo.cmd (
 call npm.cmd ci --no-fund --no-audit
 if errorlevel 1 goto missing
)
set "EXPO_PUBLIC_TOLLAB_DEMO=1"
call npm.cmd start -- --go --android --localhost --clear
pause
exit /b
:missing
echo Check Node 24, Android SDK and a running Android Studio emulator.
pause
exit /b 1
