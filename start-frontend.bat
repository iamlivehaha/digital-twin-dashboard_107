@echo off
REM ============================================================
REM  618 Digital Twin Dashboard - Frontend Launcher
REM  Double-click to start the dev server.
REM  If it closes immediately, see start-frontend.log
REM  NOTE: This file is intentionally ASCII-only to avoid
REM        encoding issues with cmd.exe on Chinese Windows.
REM ============================================================

title 618 Digital Twin Dashboard - Launcher

set "LOGFILE=%~dp0start-frontend.log"
set "PROJ_DIR=%~dp0digital-twin-dashboard"

>  "%LOGFILE%" echo [START] %date% %time%
>> "%LOGFILE%" echo [PROJ]  %PROJ_DIR%

echo.
echo ============================================================
echo   618 Digital Twin Dashboard - Dev Server
echo   Vue 3 + TypeScript + Vite
echo ============================================================
echo.

REM ---------- 1. Enter project dir ----------
cd /d "%PROJ_DIR%"
if errorlevel 1 goto ERR_DIR
>> "%LOGFILE%" echo [1] cd OK: %CD%

REM ---------- 2. Verify package.json ----------
if not exist "package.json" goto ERR_PKG
>> "%LOGFILE%" echo [2] package.json OK

REM ---------- 3. Check Node.js ----------
where node >nul 2>&1
if errorlevel 1 goto ERR_NODE
for /f "tokens=1" %%v in ('node -v') do set "NODE_VER=%%v"
echo [OK] Node.js: %NODE_VER%
>> "%LOGFILE%" echo [3] Node.js: %NODE_VER%

REM ---------- 4. Check npm ----------
where npm >nul 2>&1
if errorlevel 1 goto ERR_NPM
echo [OK] npm ready
>> "%LOGFILE%" echo [4] npm OK

REM ---------- 5. Install deps if needed ----------
if not exist "node_modules" goto NEED_INSTALL
echo [OK] Dependencies present
>> "%LOGFILE%" echo [5] node_modules exists
goto DEPS_OK

:NEED_INSTALL
echo.
echo [*] Installing dependencies (1-3 minutes)...
>> "%LOGFILE%" echo [5] npm install start
call npm install 1>>"%LOGFILE%" 2>&1
if errorlevel 1 goto ERR_INSTALL
echo [OK] Dependencies installed
>> "%LOGFILE%" echo [5] npm install OK

:DEPS_OK
echo.
echo ============================================================
echo   Starting Vite dev server...
echo   Browser will open automatically in 4 seconds
echo   URL: http://localhost:5173
echo   Press Ctrl+C to stop
echo ============================================================
echo.
>> "%LOGFILE%" echo [6] npm run dev start

REM Schedule browser open after 4s delay (independent process)
start /B cmd /c "ping 127.0.0.1 -n 5 >nul && start http://localhost:5173"

call npm run dev
>> "%LOGFILE%" echo [6] npm run dev exited
goto END

REM ================== Error branches ==================
:ERR_DIR
echo [X] Cannot enter project directory:
echo     %PROJ_DIR%
>> "%LOGFILE%" echo [ERR] cd failed
goto END

:ERR_PKG
echo [X] package.json not found
echo     Current dir: %CD%
echo     Expected: ...\618Documents\digital-twin-dashboard\
>> "%LOGFILE%" echo [ERR] package.json missing
goto END

:ERR_NODE
echo [X] Node.js not found. Please install Node.js 18+
echo     Download: https://nodejs.org/
>> "%LOGFILE%" echo [ERR] node missing
goto END

:ERR_NPM
echo [X] npm not found
>> "%LOGFILE%" echo [ERR] npm missing
goto END

:ERR_INSTALL
echo [X] npm install failed. See start-frontend.log for details.
>> "%LOGFILE%" echo [ERR] npm install failed
goto END

REM ================== End ==================
:END
echo.
echo ============================================================
echo   Script finished
echo   Log: %LOGFILE%
echo ============================================================
echo.
pause
