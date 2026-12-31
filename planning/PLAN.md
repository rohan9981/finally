# FinAlly — AI Trading Workstation

## Project Specification

## 1. Vision

FinAlly (Finance Ally) is a visually stunning AI-powered trading workstation that streams live market data, lets users trade a simulated portfolio, and integrates an LLM chat assistant that can analyze positions and execute trades on the user's behalf. It looks and feels like a modern Bloomberg terminal with an AI copilot.

This is the capstone project for an agentic AI coding course. It is built entirely by Coding Agents demonstrating how orchestrated AI agents can produce a production-quality full-stack application. Agents interact through files in `planning/`.

## 2. User Experience

### First Launch

The user runs a single Docker command (or a provided start script). A browser opens to `http://localhost:8000`. No login, no signup. They immediately see:

- A watchlist of 10 default tickers with live-updating prices in a grid
- $10,000 in virtual cash
- A dark, data-rich trading terminal aesthetic
- An AI chat panel ready to assist

### What the User Can Do

- **Watch prices stream** — prices flash green (uptick) or red (downtick) with subtle CSS animations that fade
- **View sparkline mini-charts** — price action beside each ticker in the watchlist, accumulated on the frontend from the SSE stream since page load (sparklines fill in progressively)
- **Click a ticker** to see a larger detailed chart in the main chart area
- **Buy and sell shares** — market orders only, instant fill at current price, no fees, no confirmation dialog
- **Monitor their portfolio** — a heatmap (treemap) showing positions sized by weight and colored by P&L, plus a P&L chart tracking total portfolio value over time
- **View a positions table** — ticker, quantity, average cost, current price, unrealized P&L, % change
- **Chat with the AI assistant** — ask about their portfolio, get analysis, and have the AI execute trades and manage the watchlist through natural language
- **Manage the watchlist** — add/remove tickers manually or via the AI chat

### Visual Design

- **Dark theme**: backgrounds around `#0d1117` or `#1a1a2e`, muted gray borders, no pure black
- **Price flash animations**: brief green/red background highlight on price change, fading over ~500ms via CSS transitions
- **Connection status indicator**: a small colored dot (green = connected, yellow = reconnecting, red = disconnected) visible in the header
- **Professional, data-dense layout**: inspired by Bloomberg/trading terminals — every pixel earns its place
- **Responsive but desktop-first**: optimized for wide screens, functional on tablet

### Color Scheme
- Accent Yellow: `#ecad0a`
- Blue Primary: `#209dd7`
- Purple Secondary: `#753991` (submit buttons)

## 3. Architecture Overview

### Single Container, Single Port

```
┌─────────────────────────────────────────────────┐
│  Docker Container (port 8000)                   │
│                                                 │
│  FastAPI (Python/uv)                            │
│  ├── /api/*          REST endpoints             │
│  ├── /api/stream/*   SSE streaming              │
│  └── /*              Static file serving         │
│                      (Next.js export)            │
│                                                 │
│  SQLite database (volume-mounted)               │
│  Background task: market data polling/sim        │
└─────────────────────────────────────────────────┘
```

- **Frontend**: Next.js with TypeScript, built as a static export (`output: 'export'`), served by FastAPI as static files
- **Backend**: FastAPI (Python), managed as a `uv` project
- **Database**: SQLite, single file at `db/finally.db`, volume-mounted for persistence
- **Real-time data**: Server-Sent Events (SSE) — simpler than WebSockets, one-way server→client push, works everywhere
- **AI integration**: LiteLLM → OpenRouter (Cerebras for fast inference), with structured outputs for trade execution
- **Market data**: Environment-variable driven — simulator by default, real data via Massive API if key provided

### Why These Choices

| Decision | Rationale |
|---|---|
| SSE over WebSockets | One-way push is all we need; simpler, no bidirectional complexity, universal browser support |
| Static Next.js export | Single origin, no CORS issues, one port, one container, simple deployment |
| SQLite over Postgres | No auth = no multi-user = no need for a database server; self-contained, zero config |
| Single Docker container | Students run one command; no docker-compose for production, no service orchestration |
| uv for Python | Fast, modern Python project management; reproducible lockfile; what students should learn |
| Market orders only | Eliminates order book, limit order logic, partial fills — dramatically simpler portfolio math |

---

## 4. Directory Structure

```
finally/
├── frontend/                 # Next.js TypeScript project (static export)
├── backend/                  # FastAPI uv project (Python)
│   └── db/                   # Schema definitions, seed data, migration logic
├── planning/                 # Project-wide documentation for agents
│   ├── PLAN.md               # This document
│   └── ...                   # Additional agent reference docs
├── scripts/
│   ├── start_mac.sh          # Launch Docker container (macOS/Linux)
│   ├── stop_mac.sh           # Stop Docker container (macOS/Linux)
│   ├── start_windows.ps1     # Launch Docker container (Windows PowerShell)
│   └── stop_windows.ps1      # Stop Docker container (Windows PowerShell)
├── test/                     # Playwright E2E tests + docker-compose.test.yml
├── db/                       # Volume mount target (SQLite file lives here at runtime)
│   └── .gitkeep              # Directory exists in repo; finally.db is gitignored
├── Dockerfile                # Multi-stage build (Node → Python)
├── docker-compose.yml        # Optional convenience wrapper
├── .env                      # Environment variables (gitignored, .env.example committed)
└── .gitignore
```

### Key Boundaries

- **`frontend/`** is a self-contained Next.js project. It knows nothing about Python. It talks to the backend via `/api/*` endpoints and `/api/stream/*` SSE endpoints. Internal structure is up to the Frontend Engineer agent.
- **`backend/`** is a self-contained uv project with its own `pyproject.toml`. It owns all server logic including database initialization, schema, seed data, API routes, SSE streaming, market data, and LLM integration. Internal structure is up to the Backend/Market Data agents.
- **`backend/db/`** contains schema SQL definitions and seed logic. The backend initializes the database at startup — creating tables and seeding default data if the SQLite file doesn't exist or is empty.
- **`db/`** at the top level is the runtime volume mount point. The SQLite file (`db/finally.db`) is created here by the backend and persists across container restarts via Docker volume.
- **`planning/`** contains project-wide documentation, including this plan. All agents reference files here as the shared contract.
- **`test/`** contains Playwright E2E tests and supporting infrastructure (e.g., `docker-compose.test.yml`). Unit tests live within `frontend/` and `backend/` respectively, following each framework's conventions.
- **`scripts/`** contains start/stop scripts that wrap Docker commands.

---

## 5. Environment Variables

```bash
# Required: OpenRouter API key for LLM chat functionality
OPENROUTER_API_KEY=your-openrouter-api-key-here

# Optional: Massive (Polygon.io) API key for real market data
# If not set, the built-in market simulator is used (recommended for most users)
MASSIVE_API_KEY=

# Optional: Set to "true" for deterministic mock LLM responses (testing)
LLM_MOCK=false
```

### Behavior

- If `MASSIVE_API_KEY` is set and non-empty → backend uses Massive REST API for market data
- If `MASSIVE_API_KEY` is absent or empty → backend uses the built-in market simulator
- If `LLM_MOCK=true` → backend returns deterministic mock LLM responses (for E2E tests)
- The backend reads `.env` from the project root (mounted into the container or read via docker `--env-file`)

---

## 6. Market Data

### Two Implementations, One Interface

Both the simulator and the Massive client implement the same abstract interface. The backend selects which to use based on the environment variable. All downstream code (SSE streaming, price cache, frontend) is agnostic to the source.

### Simulator (Default)

- Generates prices using geometric Brownian motion (GBM) with configurable drift and volatility per ticker
- Updates at ~500ms intervals
- Correlated moves across tickers (e.g., tech stocks move together)
- Occasional random "events" — sudden 2-5% moves on a ticker for drama, fading back with a half-life of about a minute so they don't compound
- Starts from realistic seed prices (e.g., AAPL ~$190, GOOGL ~$175, etc.); a ticker without a seed price gets a random $50-300 price the first time it is added
- Resumes from the last saved price after a restart (see `last_prices` in §7), so positions keep sensible values
- Runs as an in-process background task — no external dependencies

### Massive API (Optional)

- REST API polling (not WebSocket) — simpler, works on all tiers
- Polls for all tracked tickers (see below) on a configurable interval
- Free tier (5 calls/min): poll every 15 seconds
- Paid tiers: poll every 2-15 seconds depending on tier
- Parses REST response into the same format as the simulator

### Tracked Tickers

- The market data source tracks the union of the watchlist and all open positions, both at startup and as either changes
- Removing a held ticker from the watchlist does not stop tracking it, so it can still be valued and sold
- Tracking stops once a ticker is neither watched nor held

### Shared Price Cache

- A single background task (simulator or Massive poller) writes to an in-memory price cache
- The cache holds the latest price, previous price, timestamp, and reference price for each ticker
- The reference price is the basis for daily change %: the first price since the app started (simulator), or the previous close, `prev_day.close` (Massive)
- SSE streams read from this cache and push updates to connected clients
- This architecture supports future multi-user scenarios without changes to the data layer

### SSE Streaming

- Endpoint: `GET /api/stream/prices`
- Long-lived SSE connection; client uses native `EventSource` API
- Server checks for changes every ~500ms and sends an event only when something changed
- Each event is one JSON object holding all tracked tickers, keyed by symbol; see §8 for the format
- The stream can include held tickers that are not watched, so the watchlist panel takes its list of tickers from `/api/watchlist`, not from the stream
- Client handles reconnection automatically (EventSource has built-in retry)

---

## 7. Database

### SQLite with Automatic Initialization

The backend checks for the SQLite database at startup, before market data starts. If the file doesn't exist or tables are missing, it creates the schema and seeds default data. This means:

- No separate migration step
- No manual database setup
- Fresh Docker volumes start with a clean, seeded database automatically

### Schema

All tables include a `user_id` column defaulting to `"default"`. This is hardcoded for now (single-user) but enables future multi-user support without schema migration.

**users_profile** — User state (cash balance)
- `id` TEXT PRIMARY KEY (default: `"default"`)
- `cash_balance` REAL (default: `10000.0`)
- `created_at` TEXT (ISO timestamp)

**watchlist** — Tickers the user is watching
- `id` TEXT PRIMARY KEY (UUID)
- `user_id` TEXT (default: `"default"`)
- `ticker` TEXT
- `added_at` TEXT (ISO timestamp)
- UNIQUE constraint on `(user_id, ticker)`

**positions** — Current holdings (one row per ticker per user)
- `id` TEXT PRIMARY KEY (UUID)
- `user_id` TEXT (default: `"default"`)
- `ticker` TEXT
- `quantity` REAL (fractional shares supported)
- `avg_cost` REAL
- `updated_at` TEXT (ISO timestamp)
- UNIQUE constraint on `(user_id, ticker)`

**trades** — Trade history (append-only log)
- `id` TEXT PRIMARY KEY (UUID)
- `user_id` TEXT (default: `"default"`)
- `ticker` TEXT
- `side` TEXT (`"buy"` or `"sell"`)
- `quantity` REAL (fractional shares supported)
- `price` REAL
- `executed_at` TEXT (ISO timestamp)

**portfolio_snapshots** — Portfolio value over time (for P&L chart). Recorded every 30 seconds by a background task, and immediately after each trade execution.
- `id` TEXT PRIMARY KEY (UUID)
- `user_id` TEXT (default: `"default"`)
- `total_value` REAL
- `recorded_at` TEXT (ISO timestamp)

**chat_messages** — Conversation history with LLM
- `id` TEXT PRIMARY KEY (UUID)
- `user_id` TEXT (default: `"default"`)
- `role` TEXT (`"user"` or `"assistant"`)
- `content` TEXT
- `actions` TEXT (JSON — trades executed, watchlist changes made; null for user messages). Same `trades` and `watchlist_changes` result format as `/api/chat` in §8
- `created_at` TEXT (ISO timestamp)

**last_prices** — Last simulated price per ticker, so the simulator can resume after a restart. Saved with each 30-second snapshot, when a ticker stops being tracked, and at shutdown. Not used with Massive.
- `ticker` TEXT PRIMARY KEY
- `price` REAL
- `updated_at` TEXT (ISO timestamp)

### Default Seed Data

- One user profile: `id="default"`, `cash_balance=10000.0`
- Ten watchlist entries: AAPL, GOOGL, MSFT, AMZN, TSLA, NVDA, META, JPM, V, NFLX

---

## 8. API Endpoints

### Market Data
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/stream/prices` | SSE stream of live price updates |

### Portfolio
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/portfolio` | Current positions, cash balance, total value, unrealized P&L |
| POST | `/api/portfolio/trade` | Execute a trade: `{ticker, quantity, side}` |
| GET | `/api/portfolio/history` | Portfolio value snapshots over time (for P&L chart) |

### Watchlist
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/watchlist` | Current watchlist tickers with latest prices |
| POST | `/api/watchlist` | Add a ticker: `{ticker}` |
| DELETE | `/api/watchlist/{ticker}` | Remove a ticker |

### Chat
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/chat` | Conversation history, oldest first |
| POST | `/api/chat` | Send a message, receive complete JSON response (message + executed actions) |

### System
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check (for Docker/deployment) |

### Conventions

- **Errors**: every error, including request validation, has the body `{"error": "Insufficient cash"}`. Use 400 for invalid input or a rejected trade, 404 for removing a ticker that is not on the watchlist, 409 when a ticker has no price yet, and 503 when the LLM is unavailable. FastAPI's default 422 responses must be converted to this format with status 400.
- **Tickers**: trimmed and uppercased on input, then must match `^[A-Z][A-Z.]{0,5}$`, otherwise 400.
- **Timestamps**: ISO 8601 strings in UTC, except the price stream, which uses Unix seconds.
- **Numbers**: plain JSON numbers. Percentages are in percent, so `0.79` means 0.79%. The frontend does the display formatting.
- **Missing prices**: with Massive, a new ticker has no price until the next poll. Its price fields are `null`, the UI shows "—", and it cannot be traded.

### Trading Rules

These apply equally to manual and AI trades.

- `side` is `"buy"` or `"sell"`; `quantity` must be a finite number above zero, and fractions are allowed
- Buys need enough cash and set `avg_cost` to the weighted average; sells need enough shares and leave `avg_cost` unchanged; there is no short selling
- A position whose quantity falls to zero, within `1e-9`, is deleted
- Buying a ticker that is not on the watchlist adds it to the watchlist first. It stays there even if the trade is then rejected. Selling never changes the watchlist
- Cash, position, trade log and snapshot change in one database transaction

### Request and Response Formats

**`GET /api/stream/prices`**: each SSE `data:` payload:

```json
{
  "AAPL": {
    "ticker": "AAPL",
    "price": 190.50,
    "previous_price": 190.48,
    "timestamp": 1798700000.0,
    "change": 0.02,
    "change_percent": 0.0105,
    "direction": "up",
    "day_change_percent": 0.2632
  }
}
```

`change`, `change_percent` and `direction` compare with the previous update. Use `day_change_percent` for the daily change column.

**`GET /api/portfolio`**

```json
{
  "cash_balance": 8095.00,
  "positions_value": 1920.00,
  "total_value": 10015.00,
  "unrealized_pnl": 15.00,
  "positions": [
    {
      "ticker": "AAPL",
      "quantity": 10,
      "avg_cost": 190.50,
      "current_price": 192.00,
      "market_value": 1920.00,
      "unrealized_pnl": 15.00,
      "unrealized_pnl_percent": 0.79
    }
  ]
}
```

A position without a price has `current_price: null` and is valued at `avg_cost` until a price arrives.

**`POST /api/portfolio/trade`**: the request, then the response, where `portfolio` has the same format as `GET /api/portfolio`:

```json
{"ticker": "AAPL", "quantity": 10, "side": "buy"}
```

```json
{
  "trade": {
    "ticker": "AAPL",
    "side": "buy",
    "quantity": 10,
    "price": 190.50,
    "executed_at": "2026-12-31T10:00:00Z"
  },
  "portfolio": {}
}
```

**`GET /api/portfolio/history?hours=24`**: oldest first. `hours` defaults to 24, and the result is thinned evenly to at most 500 points, always keeping the newest.

```json
{
  "snapshots": [
    {"recorded_at": "2026-12-31T10:00:00Z", "total_value": 10000.00}
  ]
}
```

**`GET /api/watchlist`**: in the order added. `POST` (body `{"ticker": "PYPL"}`) and `DELETE` return the same format with the updated list. Adding a ticker already on the list succeeds without changing anything.

```json
{
  "tickers": [
    {"ticker": "AAPL", "price": 190.50, "day_change_percent": 0.2632}
  ]
}
```

**`POST /api/chat`**: the request, then the response:

```json
{"message": "Buy 10 AAPL and 500 NVDA, and watch PYPL"}
```

```json
{
  "role": "assistant",
  "content": "I'll place both orders and add PYPL to your watchlist.",
  "created_at": "2026-12-31T10:00:00Z",
  "trades": [
    {"ticker": "AAPL", "side": "buy", "quantity": 10, "status": "executed", "price": 190.50, "error": null},
    {"ticker": "NVDA", "side": "buy", "quantity": 500, "status": "failed", "price": null, "error": "Insufficient cash"}
  ],
  "watchlist_changes": [
    {"ticker": "PYPL", "action": "add", "status": "executed", "error": null}
  ]
}
```

If the LLM call fails, or no API key is set, return 503 with a friendly `error` that the chat panel shows. Neither message is saved.

**`GET /api/chat`**: `{"messages": [...]}`, each in the response format above. User messages have empty `trades` and `watchlist_changes`.

**`GET /api/health`**: `{"status": "ok"}`

---

## 9. LLM Integration

When writing code to make calls to LLMs, use cerebras-inference skill to use LiteLLM via OpenRouter to the `openrouter/openai/gpt-oss-120b` model with Cerebras as the inference provider. Structured Outputs should be used to interpret the results.

There is an OPENROUTER_API_KEY in the .env file in the project root.

### How It Works

When the user sends a chat message, the backend:

1. Loads the user's current portfolio context (cash, positions with P&L, watchlist with live prices, total portfolio value)
2. Loads the last 20 messages from the `chat_messages` table, including the results of past actions
3. Constructs a prompt with a system message, portfolio context, conversation history, and the user's new message
4. Calls the LLM via LiteLLM → OpenRouter, requesting structured output, using the cerebras-inference skill
5. Parses the complete structured JSON response
6. Auto-executes the response's watchlist changes, then its trades, in order; one failure does not stop the rest
7. Stores the message and executed actions in `chat_messages`
8. Returns the complete JSON response to the frontend (no token-by-token streaming — Cerebras inference is fast enough that a loading indicator is sufficient)

### Structured Output Schema

The LLM is instructed to respond with JSON matching this schema:

```json
{
  "message": "Your conversational response to the user",
  "trades": [
    {"ticker": "AAPL", "side": "buy", "quantity": 10}
  ],
  "watchlist_changes": [
    {"ticker": "PYPL", "action": "add"}
  ]
}
```

- `message` (required): The conversational text shown to the user
- `trades` (optional): Array of trades to auto-execute. Each trade goes through the same validation as manual trades (sufficient cash for buys, sufficient shares for sells)
- `watchlist_changes` (optional): Array of watchlist modifications

### Auto-Execution

Trades specified by the LLM execute automatically — no confirmation dialog. This is a deliberate design choice:
- It's a simulated environment with fake money, so the stakes are zero
- It creates an impressive, fluid demo experience
- It demonstrates agentic AI capabilities — the core theme of the course

The LLM writes its message before the trades run, so it cannot know whether they succeed. Each action therefore returns its own status and error (see §8), and the UI shows these under the message as the authoritative result. There is no second LLM call. Past results are included in the conversation history, so the LLM knows about failures on the next turn.

### System Prompt Guidance

The LLM should be prompted as "FinAlly, an AI trading assistant" with instructions to:
- Analyze portfolio composition, risk concentration, and P&L
- Suggest trades with reasoning
- Execute trades when the user asks or agrees
- Describe trades as intent ("I'll buy 10 AAPL"), never as completed
- Manage the watchlist proactively
- Be concise and data-driven in responses
- Always respond with valid structured JSON

### LLM Mock Mode

When `LLM_MOCK=true`, the backend returns deterministic mock responses instead of calling OpenRouter. This enables:
- Fast, free, reproducible E2E tests
- Development without an API key
- CI/CD pipelines

---

## 10. Frontend Design

### Layout

The frontend is a single-page application with a dense, terminal-inspired layout. The specific component architecture and layout system is up to the Frontend Engineer, but the UI should include these elements:

- **Watchlist panel** — grid/table of watched tickers with: ticker symbol, current price (flashing green/red on change), daily change % (`day_change_percent`), and a sparkline mini-chart (accumulated from SSE since page load)
- **Main chart area** — larger chart for the currently selected ticker, with at minimum price over time. Clicking a ticker in the watchlist selects it here.
- **Portfolio heatmap** — treemap visualization where each rectangle is a position, sized by portfolio weight, colored by P&L (green = profit, red = loss)
- **P&L chart** — line chart showing total portfolio value over time, using data from `portfolio_snapshots`
- **Positions table** — tabular view of all positions: ticker, quantity, avg cost, current price, unrealized P&L, % change
- **Trade bar** — simple input area: ticker field, quantity field, buy button, sell button. Market orders, instant fill.
- **AI chat panel** — docked/collapsible sidebar. Message input, scrolling conversation history, loading indicator while waiting for LLM response. The result of each trade and watchlist change is shown inline, including failures. History is loaded from `GET /api/chat`, so it survives a page refresh.
- **Header** — portfolio total value (updating live), connection status indicator, cash balance

### Technical Notes

- Use `EventSource` for SSE connection to `/api/stream/prices`
- Canvas-based charting library preferred (Lightweight Charts or Recharts) for performance
- Price flash effect: on receiving a new price, briefly apply a CSS class with background color transition, then remove it
- All API calls go to the same origin (`/api/*`) — no CORS configuration needed
- Tailwind CSS for styling with a custom dark theme

---

## 11. Docker & Deployment

### Multi-Stage Dockerfile

```
Stage 1: Node 20 slim
  - Copy frontend/
  - npm install && npm run build (produces static export)

Stage 2: Python 3.12 slim
  - Install uv
  - Copy backend/
  - uv sync (install Python dependencies from lockfile)
  - Copy frontend build output into a static/ directory
  - Expose port 8000
  - CMD: uvicorn serving FastAPI app
```

FastAPI serves the static frontend files and all API routes on port 8000.

### Docker Volume

The SQLite database persists via a named Docker volume:

```bash
docker run -v finally-data:/app/db -p 8000:8000 --env-file .env finally
```

The `db/` directory in the project root maps to `/app/db` in the container. The backend writes `finally.db` to this path.

### Start/Stop Scripts

**`scripts/start_mac.sh`** (macOS/Linux):
- Builds the Docker image if not already built (or if `--build` flag passed)
- Runs the container with the volume mount, port mapping, and `.env` file
- Prints the URL to access the app
- Optionally opens the browser

**`scripts/stop_mac.sh`** (macOS/Linux):
- Stops and removes the running container
- Does NOT remove the volume (data persists)

**`scripts/start_windows.ps1`** / **`scripts/stop_windows.ps1`**: PowerShell equivalents for Windows.

All scripts should be idempotent — safe to run multiple times.

### Optional Cloud Deployment

The container is designed to deploy to AWS App Runner, Render, or any container platform. A Terraform configuration for App Runner may be provided in a `deploy/` directory as a stretch goal, but is not part of the core build.

---

## 12. Testing Strategy

### Unit Tests (within `frontend/` and `backend/`)

**Backend (pytest)**:
- Market data: simulator generates valid prices, GBM math is correct, Massive API response parsing works, both implementations conform to the abstract interface
- Portfolio: trade execution logic, P&L calculations, edge cases (selling more than owned, buying with insufficient cash, selling at a loss)
- LLM: structured output parsing handles all valid schemas, graceful handling of malformed responses, trade validation within chat flow
- API routes: correct status codes, response shapes, error handling

**Frontend (React Testing Library or similar)**:
- Component rendering with mock data
- Price flash animation triggers correctly on price changes
- Watchlist CRUD operations
- Portfolio display calculations
- Chat message rendering and loading state

### E2E Tests (in `test/`)

**Infrastructure**: A separate `docker-compose.test.yml` in `test/` that spins up the app container plus a Playwright container. This keeps browser dependencies out of the production image.

**Environment**: Tests run with `LLM_MOCK=true` by default for speed and determinism.

**Key Scenarios**:
- Fresh start: default watchlist appears, $10k balance shown, prices are streaming
- Add and remove a ticker from the watchlist
- Buy shares: cash decreases, position appears, portfolio updates
- Sell shares: cash increases, position updates or disappears
- Portfolio visualization: heatmap renders with correct colors, P&L chart has data points
- AI chat (mocked): send a message, receive a response, trade execution appears inline
- SSE resilience: disconnect and verify reconnection

---

## 13. Review: Questions, Clarifications & Simplifications

*Reviewed 2026-12-30 and again 2026-12-31 against this plan and the completed code in `backend/app/market/`. The second pass added 13.6 and corrected the connection dot item in 13.3. Apart from 13.1, nothing here is decided yet. Once an item is resolved, update the relevant section above and delete it from this list, so agents have one source of truth.*

### 13.1 Settled decisions

The seven decisions that were listed here were settled on 2026-12-31 and written into §6 to §10, along with the API formats in §8.

### 13.2 Contradictions and errors

- **Schema location (§4)**: `backend/db/` is outside the `app` package, and `pyproject.toml` packages only `app`. Use `backend/app/db/`, which also avoids confusion with the top-level `db/`.
- **Volume (§4, §11)**: the text says the project's `db/` directory maps to `/app/db`, but the command uses the named volume `finally-data`, which never touches `db/`. *Recommend:* keep the named volume and drop the top-level `db/` from the plan.
- **Charting library (§10)**: Recharts renders SVG, not canvas. Lightweight Charts is canvas but has no treemap. See 13.4 for a recommendation.
- **Node version (§11)**: Node 20 reached end of life in April 2026. Use a current LTS release, and `npm ci` instead of `npm install` for reproducible builds.

### 13.3 Gaps and risks

**Will cause bugs**

- **The LLM call can freeze price streaming.** The `cerebras` skill's examples use the synchronous `completion()`. Inside an `async` route this blocks the event loop, stalling SSE for everyone. Use `acompletion()` or a plain `def` route. Specify a timeout; §8 defines the error response.

**Underspecified contracts**

- **Mock LLM behavior (§5, §9).** E2E tests need fixed triggers, e.g. "buy 5 AAPL" always produces that trade and anything else a fixed greeting.
- **Connection dot.** `EventSource.readyState` alone is not enough: when the server is down the browser keeps retrying and stays in `CONNECTING`, so the dot would be yellow forever. *Recommend:* open = green; connecting = yellow, turning red after about 10s without a connection; closed = red. It will stay green if Massive polling fails, since the stream itself is still up. Is that acceptable?
- **Empty states.** On first launch there are no positions (heatmap), one or zero snapshots (P&L chart) and no price history (main chart). Say what each should show.

**Setup and operations**

- **Missing `.env`.** `docker run --env-file .env` fails if `.env` is absent. Start scripts should create it from `.env.example`. The app should run without an OpenRouter key, with only chat disabled.
- **Network exposure.** `-p 8000:8000` listens on all interfaces, and there is no login, so anyone on the network could spend your OpenRouter credit. Use `-p 127.0.0.1:8000:8000`. The optional cloud deployment would need some access control first.
- **Local development.** There is no non-Docker workflow. Next.js on port 3000 needs a way to reach FastAPI on 8000, and rewrites are not supported with `output: 'export'`, so they must be enabled for development only.
- **Massive free tier.** Please verify that it includes the multi-ticker snapshot endpoint the client uses; it may require a paid plan. Also, the "configurable" poll interval has no environment variable, and the factory always uses 15s.

### 13.4 Opportunities to simplify

Ordered roughly by value.

1. **Use one charting library.** Recharts covers the line charts, sparklines and treemap. SVG is fast enough here if each series is capped at a few hundred points.
2. **Compute live values in the frontend.** Total value and P&L can be derived from SSE prices plus the last `/api/portfolio` response, refetched only after a trade. This removes the need for polling.
3. **Trim the scripts.** One `docker-compose.yml` makes `docker compose up --build` and `docker compose down` work on every platform, replacing four scripts. If the scripts stay as a convenience, make them thin wrappers around it.
4. **Drop `user_id`.** It is always `"default"`, and real multi-user support would need auth and other changes anyway. If it stays, treat it as a constant and add no user handling elsewhere.
5. **Use integer primary keys instead of UUIDs.** They are simpler and give an insertion order for `trades`, `chat_messages` and `portfolio_snapshots`. For `positions` and `watchlist`, the ticker itself can be the key.
6. **Run Playwright from the host.** A second compose file with a browser container is extra machinery; Playwright can test the running app container directly. Use a fresh database for each run either way.
7. **Defer extras.** Leave Terraform, cloud deployment and tablet layout out until the core works.

### 13.5 Suggested build order

1. Backend: database, portfolio, watchlist, then chat with the mock LLM.
2. Frontend, which can run in parallel using the formats in §8.
3. Docker, then E2E tests.

### 13.6 Second pass: market data notes

The four market data bugs found in this pass (Massive timestamps, runaway simulator shocks, shared stream router, unsignalled removals) were fixed on 2026-12-31.

**Also worth stating in the plan**

- **Run one uvicorn worker (§11).** The price cache and simulator live in process memory. With more workers, each would have its own prices, and trades could fill at a price the user never saw.
- **Quiet streams (§6).** Events are sent only when prices change, so with Massive the stream is silent between polls. The frontend must not treat silence as a disconnect. A `: ping` comment every 15s would also keep proxies from closing it.
- **Closed markets (§6).** With Massive, prices stand still at night and on weekends. *Question:* should trades still fill at the last price? *Recommend:* yes, and show the price's timestamp.
- **Cerebras is preferred, not guaranteed (§9).** The skill sets only a provider `order`, so OpenRouter may fall back to a slower provider. *Question:* is that acceptable, or should fallbacks be disabled? Allowing them is more reliable, but makes the timeout in 13.3 more important.
- **Keep this review out of the contract.** `CLAUDE.md` includes this whole file in every agent's context, so undecided recommendations could be mistaken for requirements. Resolve them, or move this section to its own file, before starting the build.
