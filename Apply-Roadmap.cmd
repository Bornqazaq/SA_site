@echo off
title Master Roadmap - apply roadmap
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 or newer is required.
  pause
  exit /b 1
)
node src/apply-roadmap.mjs --apply
pause
