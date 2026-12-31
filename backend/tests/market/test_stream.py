"""Tests for the SSE streaming router."""

import json
from unittest.mock import AsyncMock, MagicMock

from app.market.cache import PriceCache
from app.market.stream import create_stream_router


async def _first_prices(router) -> dict:
    """Return the first price payload streamed by a router's /prices route."""
    request = MagicMock()
    request.is_disconnected = AsyncMock(return_value=False)
    response = await router.routes[-1].endpoint(request)
    events = response.body_iterator
    try:
        async for event in events:
            if event.startswith("data: "):
                return json.loads(event.removeprefix("data: "))
    finally:
        await events.aclose()
    raise AssertionError("stream ended without prices")


async def test_each_router_streams_its_own_cache():
    """Test that routers for separate apps don't share routes or prices."""
    first, second = PriceCache(), PriceCache()
    first.update("AAPL", 100.00)
    second.update("AAPL", 200.00)

    router_a = create_stream_router(first)
    router_b = create_stream_router(second)

    assert len(router_a.routes) == 1
    assert len(router_b.routes) == 1
    assert (await _first_prices(router_a))["AAPL"]["price"] == 100.00
    assert (await _first_prices(router_b))["AAPL"]["price"] == 200.00
