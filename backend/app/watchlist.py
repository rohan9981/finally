"""Watchlist operations."""

from uuid import uuid4

from .db import Database
from .errors import AppError
from .market import PriceCache
from .timeutil import now_iso
from .tracking import Tracker, normalize_ticker


class Watchlist:
    def __init__(self, db: Database, cache: PriceCache, tracker: Tracker) -> None:
        self._db = db
        self._cache = cache
        self._tracker = tracker

    def entries(self) -> list[dict]:
        rows = self._db.execute("SELECT ticker FROM watchlist ORDER BY added_at, rowid")
        return [self._entry(row["ticker"]) for row in rows]

    async def add(self, ticker: str) -> None:
        """Watch a ticker. Does nothing if it is already watched."""
        ticker = normalize_ticker(ticker)
        self._db.execute(
            "INSERT OR IGNORE INTO watchlist (id, ticker, added_at) VALUES (?, ?, ?)",
            (str(uuid4()), ticker, now_iso()),
        )
        await self._tracker.track(ticker)

    async def remove(self, ticker: str) -> None:
        ticker = normalize_ticker(ticker)
        if not self._db.execute("DELETE FROM watchlist WHERE ticker = ?", (ticker,)).rowcount:
            raise AppError(f"{ticker} is not on the watchlist", 404)
        await self._tracker.release(ticker)

    def _entry(self, ticker: str) -> dict:
        update = self._cache.get(ticker)
        return {
            "ticker": ticker,
            "price": update.price if update else None,
            "day_change_percent": update.day_change_percent if update else None,
        }
