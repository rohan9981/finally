# Stop FinAlly on Windows. Your portfolio is kept.
Set-Location (Split-Path $PSScriptRoot -Parent)
docker compose down
if ($LASTEXITCODE -ne 0) { exit 1 }
Write-Host "FinAlly has stopped. Your portfolio is saved."
