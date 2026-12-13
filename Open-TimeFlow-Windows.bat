@echo off
setlocal
set "APP_FILE=%~dp0TimeFlow.html"
if not exist "%APP_FILE%" set "APP_FILE=%~dp0dist\index.html"

if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app="file:///%APP_FILE:\=/%"
  exit /b 0
)
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --app="file:///%APP_FILE:\=/%"
  exit /b 0
)
start "" "%APP_FILE%"
