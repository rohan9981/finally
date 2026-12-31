"""Tests for the chat API and LLM handling."""

import asyncio
import json
import threading
from types import SimpleNamespace

import pytest

from app import llm
from app.llm import LLMReply, LLMUnavailableError


@pytest.fixture
def reply_with(monkeypatch):
    """Make the LLM return the given reply; returns the list of prompts it was sent."""

    def _set(**fields):
        prompts = []

        async def fake(messages):
            prompts.append(messages)
            return LLMReply(**{"message": "ok", **fields})

        monkeypatch.setattr(llm, "ask", fake)
        return prompts

    return _set


def ask(client, message="hello"):
    return client.post("/api/chat", json={"message": message})


def test_mock_buy_executes_trade(client):
    body = ask(client, "Please buy 5 AAPL.").json()
    assert body["role"] == "assistant"
    assert body["content"]
    assert body["created_at"].endswith("Z")
    assert body["watchlist_changes"] == []
    assert body["trades"] == [
        {
            "ticker": "AAPL",
            "side": "buy",
            "quantity": 5,
            "status": "executed",
            "price": 100.0,
            "error": None,
        }
    ]
    assert client.get("/api/portfolio").json()["cash_balance"] == 9500.0


def test_mock_greeting_has_no_actions(client):
    body = ask(client, "hello").json()
    assert body["trades"] == body["watchlist_changes"] == []


@pytest.mark.parametrize(("message", "action"), [("add PYPL", "add"), ("remove AAPL", "remove")])
def test_mock_watchlist_changes(client, message, action):
    change = ask(client, message).json()["watchlist_changes"][0]
    assert change["action"] == action
    assert change["status"] == "executed"


def test_one_failed_action_does_not_stop_the_rest(client, reply_with):
    reply_with(
        trades=[
            {"ticker": "NVDA", "side": "buy", "quantity": 500},
            {"ticker": "AAPL", "side": "buy", "quantity": 10},
        ],
        watchlist_changes=[{"ticker": "PYPL", "action": "remove"}],
    )
    body = ask(client).json()
    assert [t["status"] for t in body["trades"]] == ["failed", "executed"]
    assert body["trades"][0]["error"] == "Insufficient cash"
    assert body["trades"][0]["price"] is None
    assert body["watchlist_changes"][0]["status"] == "failed"


def test_history_returns_saved_messages(client):
    reply = ask(client, "buy 5 AAPL").json()
    messages = client.get("/api/chat").json()["messages"]
    assert [m["role"] for m in messages] == ["user", "assistant"]
    assert messages[0]["content"] == "buy 5 AAPL"
    assert messages[0]["trades"] == messages[0]["watchlist_changes"] == []
    assert messages[1] == reply


def test_prompt_has_context_past_results_and_new_message(client, reply_with):
    reply_with(trades=[{"ticker": "NVDA", "side": "buy", "quantity": 500}])
    ask(client, "first")
    prompts = reply_with()
    ask(client, "second")
    sent = prompts[0]
    assert sent[0]["role"] == "system"
    text = json.dumps(sent)
    assert "Insufficient cash" in text
    assert "10000" in text
    assert "GOOGL" in text
    assert sent[-1] == {"role": "user", "content": "second"}


def test_only_last_20_messages_are_sent(client, reply_with):
    prompts = reply_with()
    for i in range(12):
        ask(client, f"question {i}")
    conversation = [m for m in prompts[-1] if m["role"] != "system"]
    assert len(conversation) == 21
    assert conversation[0]["content"] == "question 1"


def test_llm_failure_returns_503_and_saves_nothing(client, monkeypatch):
    async def fail(messages):
        raise LLMUnavailableError("The AI assistant is unavailable")

    monkeypatch.setattr(llm, "ask", fail)
    response = ask(client)
    assert response.status_code == 503
    assert response.json() == {"error": "The AI assistant is unavailable"}
    assert client.get("/api/chat").json() == {"messages": []}


@pytest.mark.parametrize("message", ["", "   ", "x" * 4001])
def test_bad_message_returns_400(client, message):
    assert ask(client, message).status_code == 400


async def test_missing_key_is_unavailable(monkeypatch):
    monkeypatch.delenv("LLM_MOCK", raising=False)
    monkeypatch.setenv("OPENROUTER_API_KEY", " ")
    with pytest.raises(LLMUnavailableError, match="OPENROUTER_API_KEY"):
        await llm.ask([{"role": "user", "content": "hi"}])


@pytest.mark.parametrize(
    "content",
    [
        None,
        "not json",
        '{"trades": []}',
        '{"message": "x", "trades": [{"ticker": "A", "side": "hold", "quantity": 1}]}',
    ],
)
def test_malformed_reply_is_unavailable(content):
    with pytest.raises(LLMUnavailableError):
        llm.parse_reply(content)


@pytest.mark.parametrize("extra", ["", ', "trades": null, "watchlist_changes": null'])
def test_actions_are_optional(extra):
    reply = llm.parse_reply('{"message": "hi"%s}' % extra)
    assert reply.message == "hi"
    assert reply.trades == reply.watchlist_changes == []


@pytest.fixture
def real_llm(monkeypatch):
    """Turn off mock mode, with a fake in place of LiteLLM's network call."""
    monkeypatch.setenv("LLM_MOCK", "false")
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")

    def _use(complete):
        loaded_on = []

        def load():
            loaded_on.append(threading.get_ident())
            return complete

        monkeypatch.setattr(llm, "_load_completion", load)
        return loaded_on

    return _use


async def test_library_loads_off_the_event_loop(real_llm):
    """Loading LiteLLM takes seconds, which would freeze price streaming."""

    async def complete(**kwargs):
        message = SimpleNamespace(content='{"message": "hi"}')
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])

    loaded_on = real_llm(complete)
    assert (await llm.ask([])).message == "hi"
    assert loaded_on and loaded_on[0] != threading.get_ident()


async def test_slow_reply_times_out(real_llm, monkeypatch):
    monkeypatch.setattr(llm, "TIMEOUT_SECONDS", 0.01)

    async def complete(**kwargs):
        await asyncio.sleep(5)

    real_llm(complete)
    with pytest.raises(LLMUnavailableError, match="too long"):
        await llm.ask([])


async def test_api_failure_hides_details(real_llm):
    async def complete(**kwargs):
        raise RuntimeError("secret detail")

    real_llm(complete)
    with pytest.raises(LLMUnavailableError) as caught:
        await llm.ask([])
    assert "secret" not in caught.value.message


def test_reply_schema_has_no_defaults():
    """Strict structured outputs may reject schemas that contain defaults."""
    assert "default" not in json.dumps(LLMReply.model_json_schema())
