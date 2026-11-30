@echo off
setlocal
cd /d "%~dp0"
if not exist node_modules (
  echo Installing dependencies...
  call npm install
)
if not exist tools\whisper-cli.exe (
  echo Running setup (downloads Whisper + models)...
  powershell -NoProfile -ExecutionPolicy Bypass -File setup.ps1
)
echo Starting Textcap...
start "" cmd /c "npm start"
timeout /t 3 /nobreak >nul
start "" http://127.0.0.1:4177
endlocal