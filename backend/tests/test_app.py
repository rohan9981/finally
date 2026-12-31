"""Tests for app wiring: health, errors, static files, persistence and restarts."""

import asyncio

from fastapi.testclient import TestClient

from app.market.simulator import SimulatorDataSource
from app.server import create_app


def simulator_app(path):
    return create_app(
        db_path=path / "sim.db",
        static_dir=path / "static",
        source_factory=lambda cache: SimulatorDataSource(cache, event_probability=0.0),
    )


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_unknown_api_route_uses_error_format(client):
    response = client.get("/api/nope")
    assert response.status_code == 404
    assert list(response.json()) == ["error"]


def test_unexpected_error_uses_error_format(app):
    with TestClient(app, raise_server_exceptions=False) as client:
        client.app.state.services.db.execute("DROP TABLE positions")
        response = client.get("/api/portfolio")
    assert response.status_code == 500
    assert response.json() == {"error": "Internal server error"}


def test_static_frontend_is_served_beside_api(tmp_path):
    (tmp_path / "static").mkdir()
    (tmp_path / "static" / "index.html").write_text("<h1>FinAlly</h1>")
    with TestClient(simulator_app(tmp_path)) as client:
        assert "FinAlly" in client.get("/").text
        assert client.get("/api/health").json() == {"status": "ok"}
        assert list(client.get("/api/nope").json()) == ["error"]


def test_restart_keeps_portfolio_and_simulated_prices(tmp_path):
    with TestClient(simulator_app(tmp_path)) as client:
        trade = {"ticker": "PYPL", "quantity": 2, "side": "buy"}
        assert client.post("/api/portfolio/trade", json=trade).status_code == 200
        client.delete("/api/watchlist/AAPL")
        before = client.get("/api/portfolio").json()
    with TestClient(simulator_app(tmp_path)) as client:
        after = client.get("/api/portfolio").json()
        tickers = [t["ticker"] for t in client.get("/api/watchlist").json()["tickers"]]
    assert after["cash_balance"] == before["cash_balance"]
    old, new = (p["positions"][0]["current_price"] for p in (before, after))
    assert abs(new / old - 1) < 0.005
    assert "AAPL" not in tickers


def test_emptied_watchlist_is_not_reseeded(tmp_path):
    with TestClient(simulator_app(tmp_path)) as client:
        for entry in client.get("/api/watchlist").json()["tickers"]:
            client.delete(f"/api/watchlist/{entry['ticker']}")
    with TestClient(simulator_app(tmp_path)) as client:
        assert client.get("/api/watchlist").json() == {"tickers": []}


def test_held_but_unwatched_ticker_is_tracked_after_restart(tmp_path):
    with TestClient(simulator_app(tmp_path)) as client:
        client.post("/api/portfolio/trade", json={"ticker": "V", "quantity": 1, "side": "buy"})
        client.delete("/api/watchlist/V")
    with TestClient(simulator_app(tmp_path)) as client:
        assert client.get("/api/portfolio").json()["positions"][0]["current_price"] is not None


async def test_periodic_task_records_snapshots(tmp_path):
    app = create_app(
        db_path=tmp_path / "t.db", static_dir=tmp_path / "none", snapshot_interval=0.01,
        source_factory=lambda cache: SimulatorDataSource(cache),
    )
    async with app.router.lifespan_context(app):
        db = app.state.services.db
        for _ in range(200):
            await asyncio.sleep(0.01)
            if db.execute("SELECT count(*) FROM portfolio_snapshots").fetchone()[0] >= 3:
                break
        assert db.execute("SELECT count(*) FROM portfolio_snapshots").fetchone()[0] >= 3
        assert db.execute("SELECT count(*) FROM last_prices").fetchone()[0] == 10
