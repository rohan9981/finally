"""Pytest configuration and fixtures."""

import pytest
from fastapi.testclient import TestClient

from app.market import MarketDataSource, PriceCache
from app.server import create_app


@pytest.fixture
def event_loop_policy():
    """Use the default event loop policy for all async tests."""
    import asyncio

    return asyncio.DefaultEventLoopPolicy()


class FixedPriceSource(MarketDataSource):
    """Market data source whose prices only change when a test sets them."""

    PRICES = {"AAPL": 100.0, "NVDA": 800.0, "TSLA": 250.0}

    def __init__(self, cache: PriceCache) -> None:
        self.cache = cache
        self.tickers: list[str] = []
        self.unpriced = {"NOPRC"}

    async def start(self, tickers, initial_prices=None):
        for ticker in tickers:
            await self.add_ticker(ticker, (initial_prices or {}).get(ticker))

    async def stop(self):
        pass

    async def add_ticker(self, ticker, initial_price=None):
        if ticker in self.tickers:
            return
        self.tickers.append(ticker)
        if ticker not in self.unpriced:
            self.cache.update(ticker, self.PRICES.get(ticker, 50.0))

    async def remove_ticker(self, ticker):
        if ticker in self.tickers:
            self.tickers.remove(ticker)
        self.cache.remove(ticker)

    def get_tickers(self):
        return list(self.tickers)


@pytest.fixture
def app(tmp_path, monkeypatch):
    """The real app with a temporary database, fixed prices and the mock LLM."""
    monkeypatch.setenv("LLM_MOCK", "true")
    return create_app(
        db_path=tmp_path / "test.db",
        static_dir=tmp_path / "no-static",
        source_factory=FixedPriceSource,
    )


@pytest.fixture
def client(app):
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def buy(client):
    """Buy shares through the API and return the response."""

    def _buy(ticker, quantity):
        return client.post(
            "/api/portfolio/trade", json={"ticker": ticker, "quantity": quantity, "side": "buy"}
        )

    return _buy


@pytest.fixture
def sell(client):
    """Sell shares through the API and return the response."""

    def _sell(ticker, quantity):
        return client.post(
            "/api/portfolio/trade", json={"ticker": ticker, "quantity": quantity, "side": "sell"}
        )

    return _sell
