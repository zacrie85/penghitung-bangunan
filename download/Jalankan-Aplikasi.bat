@echo off
rem Jalankan-Aplikasi.bat - membuka Penghitung Bangunan Otomatis
setlocal
set "APP=%~dp0Penghitung-Bangunan.html"
if not exist "%APP%" (
  echo File Penghitung-Bangunan.html tidak ditemukan di folder ini.
  pause
  exit /b 1
)
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%LocalAppData%\Microsoft\Edge\Application\msedge.exe"
echo Membuka Penghitung Bangunan Otomatis...
if exist "%EDGE%" (
  start "" "%EDGE%" --app="file:///%APP:\=/%"
) else (
  start "" "%APP%"
)
endlocal
