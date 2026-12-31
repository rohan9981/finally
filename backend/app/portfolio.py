"""Portfolio valuation, trading and value history."""

import math
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from .db import Database
from .errors import AppError
from .market import PriceCache
from .timeutil import now_iso, to_iso
from .tracking import Tracker, normalize_ticker
from .watchlist import Watchlist

# Share quantities within this distance of zero count as zero
QUANTITY_TOLERANCE = 1e-9
# Allows spending all cash despite floating-point rounding
CASH_TOLERANCE = 1e-6
MAX_HISTORY_POINTS = 500


class Portfolio:
    def __init__(
        self, db: Database, cache: PriceCache, tracker: Tracker, watchlist: Watchlist
    ) -> None:
        self._db = db
        self._cache = cache
        self._tracker = tracker
        self._watchlist = watchlist

    def summary(self) -> dict:
        rows = self._db.execute("SELECT * FROM positions ORDER BY ticker").fetchall()
        positions = [self._position(row) for row in rows]
        cash = self._cash()
        value = sum(p["market_value"] for p in positions)
        return {
            "cash_balance": round(cash, 2),
            "positions_value": round(value, 2),
            "total_value": round(cash + value, 2),
            "unrealized_pnl": round(sum(p["unrealized_pnl"] for p in positions), 2),
            "positions": positions,
        }

    async def trade(self, ticker: str, side: str, quantity: float) -> dict:
        """Fill a market order at the current price, or raise AppError."""
        ticker = normalize_ticker(ticker)
        if side not in ("buy", "sell"):
            raise AppError("Side must be 'buy' or 'sell'")
        if not math.isfinite(quantity) or quantity <= QUANTITY_TOLERANCE:
            raise AppError("Quantity must be greater than zero")

        if side == "buy":
            await self._watchlist.add(ticker)

        with self._db.transaction():
            trade = self._fill(ticker, side, quantity)
            self._insert_snapshot()

        if side == "sell":
            await self._tracker.release(ticker)
        return trade

    def record_snapshot(self) -> None:
        with self._db.transaction():
            self._insert_snapshot()

    def history(self, hours: float) -> list[dict]:
        """Portfolio values in the last hours, oldest first, thinned to a chartable size."""
        since = to_iso(datetime.now(UTC) - timedelta(hours=hours))
        rows = self._db.execute(
            "SELECT recorded_at, total_value FROM portfolio_snapshots"
            " WHERE recorded_at >= ? ORDER BY recorded_at, rowid",
            (since,),
        ).fetchall()
        if len(rows) > MAX_HISTORY_POINTS:
            step = (len(rows) - 1) / (MAX_HISTORY_POINTS - 1)
            rows = [rows[round(i * step)] for i in range(MAX_HISTORY_POINTS)]
        return [dict(row) for row in rows]

    # --- Internals ---

    def _cash(self) -> float:
        return self._db.execute("SELECT cash_balance FROM users_profile").fetchone()[0]

    def _position(self, row) -> dict:
        price = self._cache.get_price(row["ticker"])
        quantity, avg_cost = row["quantity"], row["avg_cost"]
        cost = quantity * avg_cost
        value = quantity * (avg_cost if price is None else price)
        return {
            "ticker": row["ticker"],
            "quantity": quantity,
            "avg_cost": round(avg_cost, 4),
            "current_price": price,
            "market_value": round(value, 2),
            "unrealized_pnl": round(value - cost, 2),
            "unrealized_pnl_percent": round((value - cost) / cost * 100, 2) if cost else 0.0,
        }

    def _fill(self, ticker: str, side: str, quantity: float) -> dict:
        """Update cash, position and trade log. Must run inside a transaction."""
        row = self._db.execute(
            "SELECT quantity, avg_cost FROM positions WHERE ticker = ?", (ticker,)
        ).fetchone()
        held, avg_cost = (row["quantity"], row["avg_cost"]) if row else (0.0, 0.0)
        if side == "sell" and quantity > held + QUANTITY_TOLERANCE:
            raise AppError("Insufficient shares")

        price = self._cache.get_price(ticker)
        if price is None:
            raise AppError(f"No price available for {ticker} yet, try again shortly", 409)

        cash, amount = self._cash(), quantity * price
        if side == "buy":
            if amount > cash + CASH_TOLERANCE:
                raise AppError("Insufficient cash")
            cash = max(cash - amount, 0.0)
            avg_cost = (held * avg_cost + amount) / (held + quantity)
            held += quantity
        else:
            cash += amount
            held -= quantity

        now = now_iso()
        self._db.execute("UPDATE users_profile SET cash_balance = ?", (cash,))
        if held <= QUANTITY_TOLERANCE:
            self._db.execute("DELETE FROM positions WHERE ticker = ?", (ticker,))
        else:
            self._db.execute(
                "INSERT INTO positions (id, ticker, quantity, avg_cost, updated_at)"
                " VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id, ticker) DO UPDATE SET"
                " quantity = excluded.quantity, avg_cost = excluded.avg_cost,"
                " updated_at = excluded.updated_at",
                (str(uuid4()), ticker, held, avg_cost, now),
            )
        self._db.execute(
            "INSERT INTO trades (id, ticker, side, quantity, price, executed_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (str(uuid4()), ticker, side, quantity, price, now),
        )
        return {
            "ticker": ticker,
            "side": side,
            "quantity": quantity,
            "price": price,
            "executed_at": now,
        }

    def _insert_snapshot(self) -> None:
        self._db.execute(
            "INSERT INTO portfolio_snapshots (id, total_value, recorded_at) VALUES (?, ?, ?)",
            (str(uuid4()), self.summary()["total_value"], now_iso()),
        )
