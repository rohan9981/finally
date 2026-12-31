"""Calls the LLM, or a deterministic mock, and parses its structured reply."""

import asyncio
import logging
import os
import re
from collections.abc import Callable
from typing import Literal

from pydantic import BaseModel, Field, ValidationError, field_validator

from .errors import AppError

logger = logging.getLogger(__name__)

MODEL = "openrouter/openai/gpt-oss-120b"
EXTRA_BODY = {"provider": {"order": ["cerebras"]}}
TIMEOUT_SECONDS = 30


class LLMUnavailableError(AppError):
    def __init__(self, message: str) -> None:
        super().__init__(message, 503)


class TradeRequest(BaseModel):
    ticker: str
    side: Literal["buy", "sell"]
    quantity: float


class WatchlistChange(BaseModel):
    ticker: str
    action: Literal["add", "remove"]


def _drop_default(schema: dict) -> None:
    """Strict structured outputs may reject schemas that contain defaults."""
    schema.pop("default")


class LLMReply(BaseModel):
    message: str
    trades: list[TradeRequest] = Field([], json_schema_extra=_drop_default)
    watchlist_changes: list[WatchlistChange] = Field([], json_schema_extra=_drop_default)

    @field_validator("trades", "watchlist_changes", mode="before")
    @classmethod
    def _null_means_none(cls, value):
        return [] if value is None else value


def _uses_mock() -> bool:
    return os.environ.get("LLM_MOCK", "").strip().lower() == "true"


def _has_key() -> bool:
    return bool(os.environ.get("OPENROUTER_API_KEY", "").strip())


def _load_completion() -> Callable:
    """Import LiteLLM. Takes seconds, so call it in a thread, never on the event loop."""
    # Use its bundled price list instead of downloading one on import
    os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")
    from litellm import acompletion

    return acompletion


async def preload() -> None:
    """Load LiteLLM ahead of the first chat message, if it will be needed."""
    if _has_key() and not _uses_mock():
        await asyncio.to_thread(_load_completion)


async def ask(messages: list[dict]) -> LLMReply:
    """Send a conversation to the LLM. Raises LLMUnavailableError on any failure."""
    if _uses_mock():
        return mock_reply(messages[-1]["content"])
    if not _has_key():
        raise LLMUnavailableError("AI chat needs an OPENROUTER_API_KEY in the .env file")

    try:
        acompletion = await asyncio.to_thread(_load_completion)
        async with asyncio.timeout(TIMEOUT_SECONDS):
            response = await acompletion(
                model=MODEL,
                messages=messages,
                response_format=LLMReply,
                reasoning_effort="low",
                extra_body=EXTRA_BODY,
            )
        content = response.choices[0].message.content
    except TimeoutError as e:
        raise LLMUnavailableError("The AI assistant took too long to reply, please try again") from e
    except Exception as e:  # LiteLLM raises many unrelated types
        logger.exception("LLM call failed")
        raise LLMUnavailableError("The AI assistant is unavailable, please try again") from e
    return parse_reply(content)


def parse_reply(content: str | None) -> LLMReply:
    try:
        return LLMReply.model_validate_json(content or "")
    except ValidationError as e:
        logger.warning("Malformed LLM reply: %s", e)
        raise LLMUnavailableError("The AI assistant gave an unreadable reply, please try again") from e


def mock_reply(message: str) -> LLMReply:
    """Understand "buy 5 AAPL", "sell 5 AAPL", "add PYPL" and "remove PYPL"."""
    if match := re.search(r"\b(buy|sell)\s+(\d+(?:\.\d+)?)\s+([A-Z.]+)", message, re.I):
        side, quantity, ticker = match.groups()
        side, ticker = side.lower(), ticker.rstrip(".").upper()
        return LLMReply(
            message=f"I'll {side} {quantity} {ticker}.",
            trades=[TradeRequest(ticker=ticker, side=side, quantity=float(quantity))],
        )
    if match := re.search(r"\b(add|remove)\s+([A-Z.]+)", message, re.I):
        action, ticker = match.group(1).lower(), match.group(2).rstrip(".").upper()
        return LLMReply(
            message=f"I'll {action} {ticker}.",
            watchlist_changes=[WatchlistChange(ticker=ticker, action=action)],
        )
    return LLMReply(message="Hello! I'm FinAlly, your AI trading assistant.")
