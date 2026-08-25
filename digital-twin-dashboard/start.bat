@echo off
REM ============================================================
REM  618 数字孪生大屏 - 一键启动 (Windows)
REM  用法：双击 start.bat
REM  若闪退，请查看同目录下的 start.log
REM ============================================================

title 618 数字孪生大屏 - 启动器

set "LOGFILE=%~dp0start.log"

>  "%LOGFILE%" echo [启动] %date% %time%
>> "%LOGFILE%" echo [DIR] %CD%

echo.
echo ============================================================
echo   618 数字孪生大屏 - 前端开发服务
echo ============================================================
echo.

if not exist "package.json" goto ERR_PKG
>> "%LOGFILE%" echo [1] package.json OK

where node >nul 2>&1
if errorlevel 1 goto ERR_NODE
for /f "tokens=1" %%v in ('node -v') do set "NODE_VER=%%v"
echo [OK] Node.js: %NODE_VER%
>> "%LOGFILE%" echo [2] Node.js: %NODE_VER%

where npm >nul 2>&1
if errorlevel 1 goto ERR_NPM
echo [OK] npm 已就绪
>> "%LOGFILE%" echo [3] npm OK

if not exist "node_modules" goto NEED_INSTALL
echo [OK] 依赖已存在
>> "%LOGFILE%" echo [4] node_modules exists
goto DEPS_OK

:NEED_INSTALL
echo.
echo [*] 首次运行，正在安装依赖（1-3 分钟）...
>> "%LOGFILE%" echo [4] npm install start
call npm install 1>>"%LOGFILE%" 2>&1
if errorlevel 1 goto ERR_INSTALL
echo [OK] 依赖安装完成
>> "%LOGFILE%" echo [4] npm install OK

:DEPS_OK
echo.
echo ============================================================
echo   正在启动 Vite 开发服务器...
echo   浏览器 4 秒后自动打开 http://localhost:5173
echo   按 Ctrl+C 可停止
echo ============================================================
echo.
>> "%LOGFILE%" echo [5] npm run dev start

start /B cmd /c "ping 127.0.0.1 -n 5 >nul 2>&1 && start http://localhost:5173"

call npm run dev
>> "%LOGFILE%" echo [5] npm run dev exited
goto END

:ERR_PKG
echo [X] 未找到 package.json，当前目录: %CD%
>> "%LOGFILE%" echo [ERR] package.json missing
goto END

:ERR_NODE
echo [X] 未检测到 Node.js，请先安装 Node.js 18+
echo     下载地址: https://nodejs.org/
>> "%LOGFILE%" echo [ERR] node missing
goto END

:ERR_NPM
echo [X] 未检测到 npm
>> "%LOGFILE%" echo [ERR] npm missing
goto END

:ERR_INSTALL
echo [X] npm install 失败，详情见 start.log
>> "%LOGFILE%" echo [ERR] npm install failed
goto END

:END
echo.
echo ============================================================
echo   脚本已退出
echo   日志: %LOGFILE%
echo ============================================================
echo.
pause
