"""Chat with the AI assistant, including running the actions it requests."""

import asyncio
import json
from uuid import uuid4

from . import llm
from .db import Database
from .errors import AppError
from .portfolio import Portfolio
from .timeutil import now_iso
from .watchlist import Watchlist

HISTORY_LIMIT = 20

SYSTEM_PROMPT = """\
You are FinAlly, an AI trading assistant in a simulated trading app that uses virtual money.

- Analyze portfolio composition, risk concentration and profit or loss.
- Suggest trades with brief reasoning.
- Request trades only when the user asks for them or agrees to them.
- Manage the watchlist proactively: add tickers that become relevant to the conversation.
- Write plain text without Markdown.
- Be concise and data-driven. Use only the portfolio data provided, and never invent prices.

Actions run after your message is written, so you can't know whether they will succeed.
Describe them as intent ("I'll buy 10 AAPL"), never as completed. Watchlist changes run
first, then trades in order. The user sees the result of each one. Results of earlier
actions appear in the conversation in square brackets; never write such brackets yourself.

Reply with JSON only: "message" (text for the user), "trades" (list of ticker, side "buy" or
"sell", and quantity in shares), and "watchlist_changes" (list of ticker and action "add" or
"remove"). Use empty lists when there is nothing to do.
"""


class Chat:
    def __init__(self, db: Database, portfolio: Portfolio, watchlist: Watchlist) -> None:
        self._db = db
        self._portfolio = portfolio
        self._watchlist = watchlist
        self._lock = asyncio.Lock()  # One exchange at a time, so history stays in order

    def messages(self, limit: int | None = None) -> list[dict]:
        """Saved messages, oldest first; only the newest ones if limit is given."""
        rows = self._db.execute(
            "SELECT role, content, actions, created_at FROM chat_messages"
            " ORDER BY rowid DESC LIMIT ?",
            (-1 if limit is None else limit,),
        ).fetchall()
        return [_to_message(row) for row in reversed(rows)]

    async def send(self, text: str) -> dict:
        async with self._lock:
            asked_at = now_iso()
            reply = await llm.ask(self._prompt(text))
            changes = [await self._change_watchlist(c) for c in reply.watchlist_changes]
            trades = [await self._trade(t) for t in reply.trades]
            replied_at = now_iso()
            actions = {"trades": trades, "watchlist_changes": changes}
            self._db.executemany(
                "INSERT INTO chat_messages (id, role, content, actions, created_at)"
                " VALUES (?, ?, ?, ?, ?)",
                [
                    (str(uuid4()), "user", text, None, asked_at),
                    (str(uuid4()), "assistant", reply.message, json.dumps(actions), replied_at),
                ],
            )
            return {
                "role": "assistant",
                "content": reply.message,
                "created_at": replied_at,
                **actions,
            }

    def _prompt(self, text: str) -> list[dict]:
        context = {"portfolio": self._portfolio.summary(), "watchlist": self._watchlist.entries()}
        return [
            {
                "role": "system",
                "content": f"{SYSTEM_PROMPT}\nCurrent portfolio data:\n{json.dumps(context)}",
            },
            *(_to_prompt(message) for message in self.messages(HISTORY_LIMIT)),
            {"role": "user", "content": text},
        ]

    async def _trade(self, request: llm.TradeRequest) -> dict:
        result = {**request.model_dump(), "status": "executed", "price": None, "error": None}
        try:
            trade = await self._portfolio.trade(request.ticker, request.side, request.quantity)
        except AppError as e:
            return {**result, "status": "failed", "error": e.message}
        return {**result, "ticker": trade["ticker"], "price": trade["price"]}

    async def _change_watchlist(self, change: llm.WatchlistChange) -> dict:
        result = {**change.model_dump(), "status": "executed", "error": None}
        try:
            if change.action == "add":
                await self._watchlist.add(change.ticker)
            else:
                await self._watchlist.remove(change.ticker)
        except AppError as e:
            return {**result, "status": "failed", "error": e.message}
        return result


def _to_message(row) -> dict:
    actions = json.loads(row["actions"]) if row["actions"] else {}
    return {
        "role": row["role"],
        "content": row["content"],
        "created_at": row["created_at"],
        "trades": actions.get("trades", []),
        "watchlist_changes": actions.get("watchlist_changes", []),
    }


def _to_prompt(message: dict) -> dict:
    """Convert a saved message for the LLM, including what its actions led to."""
    content = message["content"]
    results = {k: message[k] for k in ("trades", "watchlist_changes") if message[k]}
    if results:
        content += f"\n[Action results: {json.dumps(results)}]"
    return {"role": message["role"], "content": content}
