@echo off
setlocal
call "%~dp0tools\env.cmd"
if not exist "dist\index.html" (
  call pnpm build
  if errorlevel 1 goto failed
)
call pnpm mobile
if not errorlevel 1 exit /b 0
:failed
pause
exit /b 1
