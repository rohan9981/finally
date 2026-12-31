#!/usr/bin/env bash
# Stop FinAlly on macOS or Linux. Your portfolio is kept.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose down
echo "FinAlly has stopped. Your portfolio is saved."
