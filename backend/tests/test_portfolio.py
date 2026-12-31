"""Tests for the portfolio API: valuation, trading rules and history."""

from datetime import UTC, datetime, timedelta

import pytest

from app.timeutil import to_iso


def cache(client):
    return client.app.state.services.cache


def watched(client):
    return [t["ticker"] for t in client.get("/api/watchlist").json()["tickers"]]


def test_new_portfolio_is_all_cash(client):
    assert client.get("/api/portfolio").json() == {
        "cash_balance": 10000.0,
        "positions_value": 0,
        "total_value": 10000.0,
        "unrealized_pnl": 0,
        "positions": [],
    }


def test_buy_fills_at_current_price(buy):
    response = buy("AAPL", 10)
    assert response.status_code == 200
    body = response.json()
    assert body["trade"]["executed_at"].endswith("Z")
    del body["trade"]["executed_at"]
    assert body["trade"] == {"ticker": "AAPL", "side": "buy", "quantity": 10, "price": 100.0}
    assert body["portfolio"]["cash_balance"] == 9000.0
    assert body["portfolio"]["positions"][0]["quantity"] == 10


def test_position_profit_follows_price(client, buy):
    buy("AAPL", 10)
    cache(client).update("AAPL", 110.0)
    portfolio = client.get("/api/portfolio").json()
    assert portfolio["total_value"] == 10100.0
    assert portfolio["unrealized_pnl"] == 100.0
    assert portfolio["positions"] == [
        {
            "ticker": "AAPL",
            "quantity": 10,
            "avg_cost": 100.0,
            "current_price": 110.0,
            "market_value": 1100.0,
            "unrealized_pnl": 100.0,
            "unrealized_pnl_percent": 10.0,
        }
    ]


def test_second_buy_averages_cost(client, buy):
    buy("AAPL", 10)
    cache(client).update("AAPL", 200.0)
    position = buy("AAPL", 30).json()["portfolio"]["positions"][0]
    assert position["avg_cost"] == 175.0


def test_selling_at_a_loss_keeps_avg_cost(client, buy, sell):
    buy("AAPL", 10)
    cache(client).update("AAPL", 80.0)
    portfolio = sell("AAPL", 4).json()["portfolio"]
    assert portfolio["cash_balance"] == 9320.0
    assert portfolio["positions"][0]["quantity"] == 6
    assert portfolio["positions"][0]["avg_cost"] == 100.0


def test_selling_everything_deletes_position(buy, sell):
    for quantity in (0.1, 0.2):
        buy("AAPL", quantity)
    response = sell("AAPL", 0.3)
    assert response.status_code == 200
    assert response.json()["portfolio"]["positions"] == []


def test_can_spend_exactly_all_cash(buy):
    response = buy("AAPL", 100)
    assert response.status_code == 200
    assert response.json()["portfolio"]["cash_balance"] == 0


def test_rejected_buy_changes_nothing(client, buy):
    before = client.get("/api/portfolio").json()
    response = buy("AAPL", 101)
    assert response.status_code == 400
    assert response.json() == {"error": "Insufficient cash"}
    assert client.get("/api/portfolio").json() == before


def test_cannot_sell_more_than_owned(buy, sell):
    buy("AAPL", 1)
    response = sell("AAPL", 2)
    assert response.status_code == 400
    assert response.json() == {"error": "Insufficient shares"}


@pytest.mark.parametrize(
    "body",
    [
        {"ticker": "AAPL", "quantity": 0, "side": "buy"},
        {"ticker": "AAPL", "quantity": -1, "side": "buy"},
        {"ticker": "AAPL", "quantity": 1e-12, "side": "buy"},
        {"ticker": "AAPL", "quantity": 1, "side": "hold"},
        {"ticker": "123", "quantity": 1, "side": "buy"},
        {"ticker": "AAPL", "side": "buy"},
        {},
    ],
)
def test_invalid_trades_return_400_with_error(client, body):
    response = client.post("/api/portfolio/trade", json=body)
    assert response.status_code == 400
    assert list(response.json()) == ["error"]
    assert isinstance(response.json()["error"], str)


@pytest.mark.parametrize("number", ["NaN", "Infinity"])
def test_non_finite_quantity_rejected(client, number):
    response = client.post(
        "/api/portfolio/trade",
        content='{"ticker": "AAPL", "side": "buy", "quantity": %s}' % number,
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 400
    assert list(response.json()) == ["error"]


def test_buying_unwatched_ticker_adds_it_to_watchlist(client, buy):
    assert buy(" pypl ", 1).status_code == 200
    assert "PYPL" in watched(client)


def test_unwatched_ticker_stays_watched_after_rejected_buy(client, buy):
    assert buy("PYPL", 1_000_000).status_code == 400
    assert "PYPL" in watched(client)


def test_ticker_without_price_returns_409(client, buy):
    response = buy("NOPRC", 1)
    assert response.status_code == 409
    assert "price" in response.json()["error"].lower()


def test_selling_never_changes_watchlist(client, buy, sell):
    buy("AAPL", 2)
    client.delete("/api/watchlist/AAPL")
    sell("AAPL", 1)
    assert "AAPL" not in watched(client)


def test_unwatched_holding_is_tracked_until_sold(client, buy, sell):
    buy("AAPL", 2)
    client.delete("/api/watchlist/AAPL")
    assert client.get("/api/portfolio").json()["positions"][0]["current_price"] == 100.0
    sell("AAPL", 2)
    assert "AAPL" not in cache(client)


def test_position_without_price_valued_at_cost(client, buy):
    buy("AAPL", 10)
    cache(client).remove("AAPL")
    portfolio = client.get("/api/portfolio").json()
    assert portfolio["positions"][0]["current_price"] is None
    assert portfolio["positions"][0]["unrealized_pnl"] == 0
    assert portfolio["total_value"] == 10000.0


def test_trade_failure_midway_rolls_back(client, buy):
    """A trade is all or nothing, even if the last write fails."""
    db = client.app.state.services.db
    db.execute("DROP TABLE portfolio_snapshots")
    with pytest.raises(Exception, match="portfolio_snapshots"):
        buy("AAPL", 10)
    portfolio = client.get("/api/portfolio").json()
    assert portfolio["cash_balance"] == 10000.0
    assert portfolio["positions"] == []


def test_history_starts_with_one_point_and_grows_with_trades(client, buy):
    assert [s["total_value"] for s in history(client)] == [10000.0]
    buy("AAPL", 1)
    assert len(history(client)) == 2


def history(client, query=""):
    return client.get(f"/api/portfolio/history{query}").json()["snapshots"]


def insert_snapshots(client, count, age):
    now = datetime.now(UTC)
    client.app.state.services.db.executemany(
        "INSERT INTO portfolio_snapshots (id, total_value, recorded_at) VALUES (?, ?, ?)",
        [(f"s{i}", i, to_iso(now - age - timedelta(seconds=count - i))) for i in range(count)],
    )


def test_history_is_thinned_and_keeps_newest(client):
    insert_snapshots(client, 1200, timedelta(minutes=1))
    snapshots = history(client)
    times = [s["recorded_at"] for s in snapshots]
    assert len(snapshots) == 500
    assert times == sorted(times)
    assert snapshots[-1]["total_value"] == 10000.0  # recorded at startup


def test_history_hours_limits_window(client):
    insert_snapshots(client, 3, timedelta(hours=30))
    assert len(history(client)) == 1
    assert len(history(client, "?hours=48")) == 4


@pytest.mark.parametrize("hours", ["0", "-1", "abc"])
def test_history_rejects_bad_hours(client, hours):
    response = client.get(f"/api/portfolio/history?hours={hours}")
    assert response.status_code == 400
    assert list(response.json()) == ["error"]
