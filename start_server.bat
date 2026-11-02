@echo off
cd /d "%~dp0"

:menu
cls
echo ============================
echo   Kassa Pro Server boshqaruvi
echo ============================
echo.

set PID=
for /f "tokens=5" %%a in ('netstat -aon ^| findstr "0.0.0.0:3000" ^| findstr "LISTENING"') do set PID=%%a

if defined PID (
    echo Holat: ISHLAYAPTI  ^(PID %PID%, fonda^)
) else (
    echo Holat: TOXTATILGAN
)
echo.
echo 1. Ishga tushirish (fonda)
echo 2. Toxtatish
echo 3. Qayta ishga tushirish (restart)
echo 4. Log faylni korish
echo 5. Chiqish
echo.
set /p choice="Tanlang (1-5): "

if "%choice%"=="1" goto start
if "%choice%"=="2" goto stop
if "%choice%"=="3" goto restart
if "%choice%"=="4" goto viewlog
if "%choice%"=="5" goto end
goto menu

:start
if defined PID (
    echo Server allaqachon ishlayapti.
    pause
    goto menu
)
set VBS=%TEMP%\kassa_launch.vbs
echo Set WshShell = CreateObject("WScript.Shell") > "%VBS%"
echo WshShell.CurrentDirectory = "%~dp0" >> "%VBS%"
echo WshShell.Run "cmd /c node server.js >> server.log 2>&1", 0, False >> "%VBS%"
cscript //nologo "%VBS%"
del "%VBS%"
echo Server fonda ishga tushdi: http://localhost:3000
echo Loglar uchun: server.log
pause
goto menu

:stop
if defined PID (
    taskkill /F /PID %PID% >nul 2>&1
    echo Server toxtatildi.
) else (
    echo Server allaqachon toxtatilgan.
)
pause
goto menu

:restart
if defined PID (
    taskkill /F /PID %PID% >nul 2>&1
    echo Eski server toxtatildi.
    timeout /t 1 /nobreak >nul
)
set VBS=%TEMP%\kassa_launch.vbs
echo Set WshShell = CreateObject("WScript.Shell") > "%VBS%"
echo WshShell.CurrentDirectory = "%~dp0" >> "%VBS%"
echo WshShell.Run "cmd /c node server.js >> server.log 2>&1", 0, False >> "%VBS%"
cscript //nologo "%VBS%"
del "%VBS%"
echo Server fonda qayta ishga tushdi: http://localhost:3000
pause
goto menu

:viewlog
if exist server.log (
    type server.log
) else (
    echo Log fayl hali mavjud emas.
)
pause
goto menu

:end
exit
