#!/usr/bin/env bash
# Start FinAlly on macOS or Linux. Pass --build after changing the code.
set -euo pipefail
cd "$(dirname "$0")/.."

URL=http://localhost:8000

if ! docker info >/dev/null 2>&1; then
  echo "Docker isn't running. Start Docker, then run this again." >&2
  exit 1
fi
if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env. Add your OPENROUTER_API_KEY to it to use the AI chat."
fi

docker compose up --detach --wait "$@"
echo "FinAlly is running at $URL"

if command -v open >/dev/null; then
  open "$URL"
elif command -v xdg-open >/dev/null; then
  xdg-open "$URL" >/dev/null 2>&1 || true
fi
