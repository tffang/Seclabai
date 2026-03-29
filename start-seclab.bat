@echo off
setlocal

set SCRIPT_DIR=%~dp0
set SCRIPT_FILE=%SCRIPT_DIR%start-seclab.ps1

if not exist "%SCRIPT_FILE%" (
  echo [FAIL] Cannot find start-seclab.ps1 in: %SCRIPT_DIR%
  pause
  exit /b 1
)

powershell.exe -ExecutionPolicy Bypass -File "%SCRIPT_FILE%"
set EXIT_CODE=%ERRORLEVEL%

if not "%EXIT_CODE%"=="0" (
  echo.
  echo [FAIL] Startup failed. Check the output above.
  pause
)

exit /b %EXIT_CODE%
