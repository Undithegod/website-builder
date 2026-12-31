@echo off
cd /d "%~dp0"
title Game Studio
where node >nul 2>nul || (echo Install Node.js first: winget install OpenJS.NodeJS.LTS & pause & exit /b 1)
if not exist node_modules call npm install --no-audit --no-fund
node setup.mjs || (pause & exit /b 1)
start "" /b cmd /c "timeout /t 4 /nobreak >nul & start http://localhost:4848"
:run
node server.mjs
if %errorlevel%==3 (pause & exit /b 0)
echo The studio stopped. Starting again in 10 seconds. Close this window to stop it.
timeout /t 10 /nobreak >nul
goto run
