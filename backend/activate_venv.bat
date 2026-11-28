
@echo off
cd /d "%~dp0"

if not exist "venv\Scripts\python.exe" (
    echo ERROR: Project virtual environment not found!
    pause
    exit /b 1
)

call "venv\Scripts\activate.bat"

echo.
echo Checking Python environment...
where python
python -c "import sys; print('Python:', sys.executable); print('Version:', sys.version)"
echo.
cmd /k
