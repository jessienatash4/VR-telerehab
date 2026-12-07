@echo off
cd /d %~dp0

set "PYLAUNCHER="
py -3.11 -c "import sys" >nul 2>&1 && set "PYLAUNCHER=py -3.11"
if not defined PYLAUNCHER py -3.12 -c "import sys" >nul 2>&1 && set "PYLAUNCHER=py -3.12"
if not defined PYLAUNCHER py -3.10 -c "import sys" >nul 2>&1 && set "PYLAUNCHER=py -3.10"
if not defined PYLAUNCHER (
    echo ERROR: Python 3.10, 3.11, atau 3.12 diperlukan untuk MediaPipe.
    echo Pasang salah satu versi Python, lalu jalankan ulang jalankan.bat.
    pause
    exit /b 1
)

if not exist .venv\Scripts\python.exe (
    %PYLAUNCHER% -m venv .venv
)

call .venv\Scripts\activate.bat
if errorlevel 1 (
    echo ERROR: Virtual environment tidak dapat diaktifkan.
    exit /b 1
)

python -c "import sys; raise SystemExit(0 if sys.version_info[:2] in ((3,10),(3,11),(3,12)) else 1)" >nul 2>&1
if errorlevel 1 (
    echo ERROR: .venv memakai Python yang tidak didukung.
    echo Mengganti virtual environment dengan Python yang kompatibel...
    %PYLAUNCHER% -m venv --clear .venv
)

python -m pip install --upgrade pip
python -m pip install -r requirements.txt
if errorlevel 1 (
    echo ERROR: Instalasi dependency gagal.
    pause
    exit /b 1
)

python server.py %*
