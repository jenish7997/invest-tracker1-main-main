@echo off
echo Starting Investment Tracker Application...
echo.
cd /d "%~dp0"
echo Current directory: %CD%
echo.
echo Installing dependencies...
call npm install
echo.
echo Starting Angular development server on port 4200...
echo Open your browser and go to: http://localhost:4200
echo.
call npm start -- --port 4200 --host 0.0.0.0
pause
