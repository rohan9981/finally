# Backend — Developer Guide

## Project Setup

```bash
cd backend
uv sync --extra dev   # Install all dependencies including test/lint tools
```

## Running the Server

```bash
uv run uvicorn app.main:app --port 8000 --timeout-graceful-shutdown 3
```

Use a single worker: prices live in process memory. The shutdown timeout is needed because
open price streams never end on their own. Settings come from the project's `.env`; also
`DATABASE_PATH` (default `db/finally.db` in the project root) and `STATIC_DIR` (default
`frontend/out` in the project root, served at `/` if it exists).

## Structure

| Module | Purpose |
|--------|---------|
| `main.py` / `server.py` | Entry point / `create_app()`, startup, shutdown, error format |
| `routes.py` | REST endpoints, as specified in `planning/PLAN.md` section 8 |
| `services.py` | Builds the services and records snapshots every 30 seconds |
| `portfolio.py`, `watchlist.py`, `chat.py` | Business logic |
| `tracking.py` | Keeps market data in step with the watchlist and positions |
| `llm.py` | LLM call, reply schema and mock mode |
| `db/` | SQLite connection, `schema.sql` and default data |

Everything runs on the event loop with one database connection. Never block the loop, and never
`await` inside `db.transaction()`. Raise `AppError(message, status)` for expected failures.

Tests use the `client` fixture in `tests/conftest.py`: the real app with fixed prices, a temporary
database and the mock LLM.

## Market Data API

The market data subsystem lives in `app/market/`. Use these imports:

```python
from app.market import PriceCache, PriceUpdate, MarketDataSource, create_market_data_source
```

### Core Types

- **`PriceUpdate`** — Immutable dataclass: `ticker`, `price`, `previous_price`, `timestamp`, plus properties `change`, `change_percent`, `day_change_percent`, `direction` ("up"/"down"/"flat"), and `to_dict()` for JSON serialization.

- **`PriceCache`** — Thread-safe in-memory store. Key methods:
  - `update(ticker, price, timestamp=None, reference_price=None) -> PriceUpdate`
  - `get(ticker) -> PriceUpdate | None`
  - `get_price(ticker) -> float | None`
  - `get_all() -> dict[str, PriceUpdate]`
  - `remove(ticker)`
  - `version` property — monotonic counter, increments on every update or removal (for SSE change detection)

- **`MarketDataSource`** — Abstract interface implemented by `SimulatorDataSource` and `MassiveDataSource`. Lifecycle: `start(tickers, initial_prices)` -> `add_ticker()` / `remove_ticker()` -> `stop()`.

- **`create_market_data_source(cache)`** — Factory. Returns `MassiveDataSource` if `MASSIVE_API_KEY` is set, otherwise `SimulatorDataSource`.

### SSE Streaming

```python
from app.market import create_stream_router

router = create_stream_router(price_cache)  # Returns FastAPI APIRouter
# Endpoint: GET /api/stream/prices (text/event-stream)
```

### Seed Data

Default tickers: AAPL, GOOGL, MSFT, AMZN, TSLA, NVDA, META, JPM, V, NFLX. Seed prices and per-ticker volatility/drift params are in `app/market/seed_prices.py`.

## Running Tests

```bash
uv run --extra dev pytest -v              # All tests
uv run --extra dev pytest --cov=app       # With coverage
uv run --extra dev ruff check app/ tests/ # Lint
```

## Demo

```bash
uv run market_data_demo.py   # Live terminal dashboard with simulated prices
```
