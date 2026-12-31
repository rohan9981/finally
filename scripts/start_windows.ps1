# Start FinAlly on Windows. Pass -Build after changing the code.
param([switch]$Build, [switch]$NoBrowser)

$Url = "http://localhost:8000"
Set-Location (Split-Path $PSScriptRoot -Parent)

docker info --format "{{.ServerVersion}}" | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Docker isn't running. Open Docker Desktop, wait until it's ready, then run this again."
    exit 1
}
if (-not (Test-Path .env)) {
    Copy-Item .env.example .env
    Write-Host "Created .env. Add your OPENROUTER_API_KEY to it to use the AI chat."
}

$Options = @("--detach", "--wait")
if ($Build) { $Options += "--build" }
docker compose up @Options
if ($LASTEXITCODE -ne 0) {
    Write-Host "FinAlly could not start. See the messages above."
    exit 1
}

Write-Host "FinAlly is running at $Url"
if (-not $NoBrowser) { Start-Process $Url }
