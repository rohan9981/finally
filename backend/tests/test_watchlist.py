"""Tests for the watchlist API."""

import pytest

DEFAULTS = ["AAPL", "GOOGL", "MSFT", "AMZN", "TSLA", "NVDA", "META", "JPM", "V", "NFLX"]


def names(response):
    return [t["ticker"] for t in response.json()["tickers"]]


def test_default_watchlist_in_order_with_prices(client):
    response = client.get("/api/watchlist")
    assert names(response) == DEFAULTS
    assert response.json()["tickers"][0] == {
        "ticker": "AAPL",
        "price": 100.0,
        "day_change_percent": 0.0,
    }


def test_day_change_is_measured_from_reference_price(client):
    client.app.state.services.cache.update("AAPL", 105.0)
    client.app.state.services.cache.update("AAPL", 110.0)
    first = client.get("/api/watchlist").json()["tickers"][0]
    assert first["day_change_percent"] == 10.0


def test_add_normalizes_and_appends(client):
    response = client.post("/api/watchlist", json={"ticker": " brk.b "})
    assert response.status_code == 200
    assert names(response) == [*DEFAULTS, "BRK.B"]
    assert response.json()["tickers"][-1]["price"] == 50.0


def test_adding_twice_is_harmless(client):
    client.post("/api/watchlist", json={"ticker": "PYPL"})
    response = client.post("/api/watchlist", json={"ticker": "PYPL"})
    assert response.status_code == 200
    assert names(response).count("PYPL") == 1


@pytest.mark.parametrize("ticker", ["", "123", "TOOLONG", ".A", "A B", "AAPL\n;", "É"])
def test_invalid_ticker_returns_400(client, ticker):
    response = client.post("/api/watchlist", json={"ticker": ticker})
    assert response.status_code == 400
    assert list(response.json()) == ["error"]


def test_ticker_without_price_is_null(client):
    entry = client.post("/api/watchlist", json={"ticker": "NOPRC"}).json()["tickers"][-1]
    assert entry == {"ticker": "NOPRC", "price": None, "day_change_percent": None}


def test_remove_stops_tracking(client):
    response = client.delete("/api/watchlist/aapl")
    assert response.status_code == 200
    assert "AAPL" not in names(response)
    assert "AAPL" not in client.app.state.services.cache


def test_remove_unknown_returns_404(client):
    response = client.delete("/api/watchlist/PYPL")
    assert response.status_code == 404
    assert list(response.json()) == ["error"]
