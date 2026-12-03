Write-Host "Starting AQUACITY AI (Backend + Frontend)..." -ForegroundColor Cyan

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

if (-Not (Test-Path ".venv")) {
    Write-Host "Creating Python virtual environment..." -ForegroundColor Yellow
    python -m venv .venv
    .\.venv\Scripts\pip.exe install -r requirements.txt
}

if (-Not (Test-Path "frontend\node_modules")) {
    Write-Host "Installing frontend dependencies..." -ForegroundColor Yellow
    Push-Location frontend
    npm install --legacy-peer-deps
    Pop-Location
}

Write-Host "Launching FastAPI backend on http://127.0.0.1:8000 ..." -ForegroundColor Green
$backend = Start-Process -FilePath "$root\.venv\Scripts\uvicorn.exe" -ArgumentList "backend.main:app --host 127.0.0.1 --port 8000" -PassThru -NoNewWindow

Write-Host "Launching React + Three.js frontend on http://localhost:5173 ..." -ForegroundColor Green
Push-Location frontend
try {
    npm run dev
} finally {
    Stop-Process -Id $backend.Id -ErrorAction SilentlyContinue
    Pop-Location
}
