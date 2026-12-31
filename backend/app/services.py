"""Builds the app's services and runs its background work."""

import asyncio
import logging

from .chat import Chat
from .db import Database
from .market import MarketDataSource, PriceCache
from .portfolio import Portfolio
from .tracking import Tracker
from .watchlist import Watchlist

logger = logging.getLogger(__name__)


class Services:
    """Everything the routes need, for one running app."""

    def __init__(self, db: Database, cache: PriceCache, source: MarketDataSource) -> None:
        self.db = db
        self.cache = cache
        self.tracker = Tracker(db, cache, source)
        self.watchlist = Watchlist(db, cache, self.tracker)
        self.portfolio = Portfolio(db, cache, self.tracker, self.watchlist)
        self.chat = Chat(db, self.portfolio, self.watchlist)

    async def record_periodically(self, interval: float) -> None:
        """Save a portfolio snapshot and the simulated prices, now and every interval."""
        while True:
            try:
                self.portfolio.record_snapshot()
                self.tracker.save_prices()
            except Exception:
                logger.exception("Recording the portfolio failed")
            await asyncio.sleep(interval)
