@echo off
setlocal
cd /d "%~dp0"

if not exist node_modules (
  echo Installing Textcap components...
  call npm install
  if errorlevel 1 goto failed
)

if not exist tools\whisper-cli.exe (
  echo Preparing Textcap for first use...
  powershell -NoProfile -ExecutionPolicy Bypass -File setup.ps1
  if errorlevel 1 goto failed
)

powershell -NoProfile -ExecutionPolicy Bypass -File start.ps1
if errorlevel 1 goto failed
endlocal
exit /b 0

:failed
echo.
echo Textcap could not start. Check data\server-error.log for details.
pause
endlocal
exit /b 1
