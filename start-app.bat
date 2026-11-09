@echo off
title Safe Recorder Launcher

cd /d "%~dp0"
set ELECTRON_RUN_AS_NODE=

echo ================================================================
echo                     Safe Recorder Launcher
echo ================================================================
echo.

:: 1. Check Node.js
where node >nul 2>nul
if %errorlevel% equ 0 goto CHECK_DEPS

if exist "%ProgramFiles%\nodejs\node.exe" (
    set "PATH=%ProgramFiles%\nodejs;%PATH%"
    goto CHECK_DEPS
)
if exist "%ProgramFiles(x86)%\nodejs\node.exe" (
    set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
    goto CHECK_DEPS
)
if exist "%LocalAppData%\Programs\nodejs\node.exe" (
    set "PATH=%LocalAppData%\Programs\nodejs;%PATH%"
    goto CHECK_DEPS
)

:: If not found, download and install Node.js
echo [!] Node.js was not found on this computer.
echo [*] Downloading and installing Node.js LTS automatically...
echo.

where winget >nul 2>nul
if %errorlevel% equ 0 (
    echo [*] Installing Node.js via winget...
    winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements --silent
    goto AFTER_NODE_INSTALL
)

echo [*] Downloading Node.js LTS installer via PowerShell...
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; $installer = Join-Path $env:TEMP 'nodejs_installer.msi'; Invoke-WebRequest -Uri 'https://nodejs.org/dist/v20.18.0/node-v20.18.0-x64.msi' -OutFile $installer; Start-Process msiexec.exe -ArgumentList '/i', $installer, '/passive' -Wait"

:AFTER_NODE_INSTALL
set "PATH=%ProgramFiles%\nodejs;%ProgramFiles(x86)%\nodejs;%LocalAppData%\Programs\nodejs;%PATH%"
where node >nul 2>nul
if %errorlevel% equ 0 (
    echo [OK] Node.js installed successfully!
    echo.
    goto CHECK_DEPS
)

echo.
echo [ERROR] Could not install Node.js automatically.
echo Please install Node.js LTS manually from: https://nodejs.org
echo.
pause
exit /b 1

:CHECK_DEPS
:: 2. Check dependencies
if not exist "node_modules" goto INSTALL_DEPS
if not exist "node_modules\electron\dist\electron.exe" goto INSTALL_DEPS
if not exist "node_modules\ffmpeg-static\ffmpeg.exe" goto INSTALL_DEPS
goto RUN_APP

:INSTALL_DEPS
echo.
echo ================================================================
echo  Downloading required packages (npm install)...
echo  This takes 1-2 minutes depending on your internet connection.
echo  Please wait...
echo ================================================================
echo.
call npm install
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Failed to install packages. Please check your internet connection.
    echo.
    pause
    exit /b 1
)

if not exist "node_modules\electron\dist\electron.exe" (
    echo [*] Configuring Electron binary...
    node "node_modules\electron\install.js"
)
if not exist "node_modules\ffmpeg-static\ffmpeg.exe" (
    echo [*] Configuring FFmpeg binary...
    node "node_modules\ffmpeg-static\install.js"
)
echo.
echo [OK] All packages ready!
echo.

:RUN_APP
echo Starting Safe Recorder...
call npm start
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Application exited with error.
    pause
)
