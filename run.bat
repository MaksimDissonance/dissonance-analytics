@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Dissonance Analytics

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js not found. Install Node.js 20.9+ from https://nodejs.org and run run.bat again.
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo First launch: installing dependencies. This can take a few minutes...
  call npm install
  if errorlevel 1 (
    echo npm install failed. Check the internet connection and try again.
    pause
    exit /b 1
  )
)

node scripts\run-local.mjs
if errorlevel 1 pause
endlocal
