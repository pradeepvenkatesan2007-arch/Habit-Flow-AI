param(
    [switch]$Build,
    [switch]$Test
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    throw "Backend virtualenv not found at $VenvPython. Run 'python -m venv backend\.venv' and install backend\requirements.txt."
}

$EnvFile = Join-Path $BackendDir ".env"
$EnvExample = Join-Path $BackendDir ".env.example"
if (-not (Test-Path $EnvFile) -and (Test-Path $EnvExample)) {
    Copy-Item $EnvExample $EnvFile
    Write-Host "Created backend\.env from .env.example" -ForegroundColor Cyan
}

if ($Test) {
    Write-Host "Running backend pytest suite..." -ForegroundColor Cyan
    Push-Location $BackendDir
    & $VenvPython -m pytest -v
    $code = $LASTEXITCODE
    Pop-Location
    if ($code -ne 0) { exit $code }
}

if ($Build) {
    Write-Host "Building frontend production bundle..." -ForegroundColor Cyan
    Push-Location $FrontendDir
    npm run build
    $code = $LASTEXITCODE
    Pop-Location
    if ($code -ne 0) { exit $code }
}

Write-Host "Starting HabitFlow AI Backend (http://127.0.0.1:8000)..." -ForegroundColor Green
$BackendProc = Start-Process -FilePath $VenvPython `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory $BackendDir `
    -PassThru

Write-Host "Starting HabitFlow AI Frontend (http://127.0.0.1:5173)..." -ForegroundColor Green
$FrontendProc = Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c", "npm run dev -- --host 127.0.0.1 --port 5173" `
    -WorkingDirectory $FrontendDir `
    -PassThru

Write-Host ""
Write-Host "HabitFlow AI is running!" -ForegroundColor Magenta
Write-Host "  App UI  : http://127.0.0.1:5173/"
Write-Host "  API Docs: http://127.0.0.1:8000/docs"
Write-Host "  Admin   : admin@habitflow.ai / Admin123!"
Write-Host "Press Ctrl+C to stop both servers." -ForegroundColor Yellow

try {
    while (-not $BackendProc.HasExited -and -not $FrontendProc.HasExited) {
        Start-Sleep -Seconds 1
    }
}
finally {
    if ($BackendProc -and -not $BackendProc.HasExited) { Stop-Process -Id $BackendProc.Id -Force }
    if ($FrontendProc -and -not $FrontendProc.HasExited) { Stop-Process -Id $FrontendProc.Id -Force }
}
