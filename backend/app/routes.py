"""REST endpoints. Formats are specified in planning/PLAN.md section 8.

Handlers are async so that everything runs on the event loop: the database
connection is shared, and trades must not interleave.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field, StringConstraints

from .services import Services

router = APIRouter(prefix="/api")


def get_services(request: Request) -> Services:
    return request.app.state.services


ServicesDep = Annotated[Services, Depends(get_services)]


class TradeBody(BaseModel):
    ticker: str
    quantity: float
    side: Literal["buy", "sell"]


class TickerBody(BaseModel):
    ticker: str


class ChatBody(BaseModel):
    message: Annotated[
        str, StringConstraints(strip_whitespace=True), Field(min_length=1, max_length=4000)
    ]


@router.get("/health")
async def health() -> dict:
    return {"status": "ok"}


@router.get("/portfolio")
async def get_portfolio(services: ServicesDep) -> dict:
    return services.portfolio.summary()


@router.post("/portfolio/trade")
async def post_trade(body: TradeBody, services: ServicesDep) -> dict:
    trade = await services.portfolio.trade(body.ticker, body.side, body.quantity)
    return {"trade": trade, "portfolio": services.portfolio.summary()}


@router.get("/portfolio/history")
async def get_history(
    services: ServicesDep, hours: Annotated[float, Query(gt=0, le=87600)] = 24
) -> dict:
    return {"snapshots": services.portfolio.history(hours)}


@router.get("/watchlist")
async def get_watchlist(services: ServicesDep) -> dict:
    return {"tickers": services.watchlist.entries()}


@router.post("/watchlist")
async def add_to_watchlist(body: TickerBody, services: ServicesDep) -> dict:
    await services.watchlist.add(body.ticker)
    return {"tickers": services.watchlist.entries()}


@router.delete("/watchlist/{ticker}")
async def remove_from_watchlist(ticker: str, services: ServicesDep) -> dict:
    await services.watchlist.remove(ticker)
    return {"tickers": services.watchlist.entries()}


@router.get("/chat")
async def get_chat(services: ServicesDep) -> dict:
    return {"messages": services.chat.messages()}


@router.post("/chat")
async def post_chat(body: ChatBody, services: ServicesDep) -> dict:
    return await services.chat.send(body.message)
