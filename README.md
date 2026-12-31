# FinAlly — AI Trading Workstation

A visually stunning AI-powered trading workstation that streams live market data, simulates portfolio trading, and integrates an LLM chat assistant that can analyze positions and execute trades via natural language.

Built entirely by coding agents as a capstone project for an agentic AI coding course.

## Features

- **Live price streaming** via SSE with green/red flash animations
- **Simulated portfolio** — $10k virtual cash, market orders, instant fills
- **Portfolio visualizations** — heatmap (treemap), P&L chart, positions table
- **AI chat assistant** — analyzes holdings, suggests and auto-executes trades
- **Watchlist management** — track tickers manually or via AI
- **Dark terminal aesthetic** — Bloomberg-inspired, data-dense layout

## Architecture

Single Docker container serving everything on port 8000:

- **Frontend**: Next.js (static export) with TypeScript and Tailwind CSS
- **Backend**: FastAPI (Python/uv) with SSE streaming
- **Database**: SQLite with lazy initialization
- **AI**: LiteLLM → OpenRouter (Cerebras inference) with structured outputs
- **Market data**: Built-in GBM simulator (default) or Massive API (optional)

## Quick Start

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/), running.

**Windows** (PowerShell):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start_windows.ps1
```

**macOS or Linux**:

```bash
./scripts/start_mac.sh
```

The first start takes a few minutes to build. The app then opens at http://localhost:8000, and
is reachable only from your own computer. Everything except the AI chat works without any keys;
for the chat, add your `OPENROUTER_API_KEY` to `.env` and start again.

- **Stop**: `scripts\stop_windows.ps1` (run it the same way) or `./scripts/stop_mac.sh`. Your portfolio is kept.
- **Rebuild after changing the code**: add `-Build` (Windows) or `--build` (macOS, Linux).
- **Start over with $10,000**: stop the app, then run `docker volume rm finally-data`.

## Development

See [backend/CLAUDE.md](backend/CLAUDE.md) and [frontend/README.md](frontend/README.md) to run
each part without Docker. To test the whole app in a browser (Docker must be running):

```bash
cd test
npm ci
npx playwright install chromium
npm test
```

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `OPENROUTER_API_KEY` | For AI chat | OpenRouter API key for AI chat |
| `MASSIVE_API_KEY` | No | Massive (Polygon.io) key for real market data; omit to use simulator |
| `LLM_MOCK` | No | Set `true` for deterministic mock LLM responses (testing) |

## Project Structure

```
finally/
├── frontend/    # Next.js static export
├── backend/     # FastAPI uv project
├── planning/    # Project documentation and agent contracts
├── test/        # Playwright E2E tests
└── scripts/     # Start/stop helpers
```

## License

See [LICENSE](LICENSE).
