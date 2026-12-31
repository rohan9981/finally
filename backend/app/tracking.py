"""Decides which tickers have live prices: everything watched or held."""

import re
from datetime import UTC, datetime

from .db import Database
from .errors import AppError
from .market import MarketDataSource, PriceCache
from .timeutil import to_iso

TICKER_PATTERN = re.compile(r"[A-Z][A-Z.]{0,5}")


def normalize_ticker(ticker: str) -> str:
    ticker = ticker.strip().upper()
    if not TICKER_PATTERN.fullmatch(ticker):
        raise AppError("Invalid ticker: use up to 6 letters or dots, starting with a letter")
    return ticker


class Tracker:
    """Keeps the market data source in step with the watchlist and positions."""

    def __init__(self, db: Database, cache: PriceCache, source: MarketDataSource) -> None:
        self._db = db
        self._cache = cache
        self._source = source

    async def start(self) -> None:
        rows = self._db.execute(
            "SELECT ticker FROM watchlist UNION SELECT ticker FROM positions"
        ).fetchall()
        saved = self._db.execute("SELECT ticker, price FROM last_prices").fetchall()
        await self._source.start([r["ticker"] for r in rows], {r["ticker"]: r["price"] for r in saved})

    async def stop(self) -> None:
        self.save_prices()
        await self._source.stop()

    async def track(self, ticker: str) -> None:
        if ticker in self._source.get_tickers():
            return
        saved = self._db.execute(
            "SELECT price FROM last_prices WHERE ticker = ?", (ticker,)
        ).fetchone()
        await self._source.add_ticker(ticker, saved["price"] if saved else None)

    async def release(self, ticker: str) -> None:
        """Stop tracking a ticker, unless it is still watched or held."""
        needed = self._db.execute(
            "SELECT 1 FROM watchlist WHERE ticker = ? UNION SELECT 1 FROM positions WHERE ticker = ?",
            (ticker, ticker),
        ).fetchone()
        if not needed:
            self.save_prices()
            await self._source.remove_ticker(ticker)

    def save_prices(self) -> None:
        """Save simulated prices so they can be resumed later."""
        if not self._source.simulated:
            return
        self._db.executemany(
            "INSERT OR REPLACE INTO last_prices (ticker, price, updated_at) VALUES (?, ?, ?)",
            [
                (u.ticker, u.price, to_iso(datetime.fromtimestamp(u.timestamp, UTC)))
                for u in self._cache.get_all().values()
            ],
        )
