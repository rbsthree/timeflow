@echo off
rem Adds TimeFlow to the Start menu so it can be searched for and pinned to the taskbar.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-windows.ps1"
echo.
pause
