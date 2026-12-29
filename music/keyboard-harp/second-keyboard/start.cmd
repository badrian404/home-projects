@echo off
title Keyboard Harp - second keyboard
cd /d "%~dp0"
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" (
  echo This helper needs 64-bit Windows 10 or 11 with .NET Framework 4.
  pause
  exit /b 1
)
"%CSC%" /nologo /platform:x64 /optimize /codepage:65001 /out:HarpKeyboard.exe HarpKeyboard.cs
if errorlevel 1 (
  echo.
  echo Could not build the helper. If it is already running, use that window.
  pause
  exit /b 1
)
HarpKeyboard.exe
echo.
pause
