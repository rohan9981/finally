import { act } from "@testing-library/react";
import { vi } from "vitest";
import type { ChatMessage, Portfolio, WatchlistEntry } from "@/lib/types";

/** Stands in for the browser's EventSource, driven by the test. */
export class FakeEventSource {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 2;
  static instances: FakeEventSource[] = [];
  static get latest() {
    return this.instances[this.instances.length - 1];
  }

  readyState = FakeEventSource.CONNECTING;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;

  constructor(readonly url: string) {
    FakeEventSource.instances.push(this);
  }
  close() {
    this.readyState = FakeEventSource.CLOSED;
  }
  open() {
    this.readyState = FakeEventSource.OPEN;
    act(() => this.onopen?.());
  }
  fail(readyState = FakeEventSource.CONNECTING) {
    this.readyState = readyState;
    act(() => this.onerror?.());
  }
  /** Send prices, e.g. { AAPL: [101, 100] } for a move from 100 to 101. */
  send(prices: Record<string, [price: number, previous: number]>, timestamp = 1_798_700_000) {
    const data = Object.fromEntries(
      Object.entries(prices).map(([ticker, [price, previous_price]]) => [
        ticker,
        {
          ticker,
          price,
          previous_price,
          timestamp,
          change: price - previous_price,
          change_percent: 0,
          direction: price > previous_price ? "up" : price < previous_price ? "down" : "flat",
          day_change_percent: 1.5,
        },
      ]),
    );
    act(() => this.onmessage?.({ data: JSON.stringify(data) }));
  }
}

export const EMPTY_PORTFOLIO: Portfolio = {
  cash_balance: 10000,
  positions_value: 0,
  total_value: 10000,
  unrealized_pnl: 0,
  positions: [],
};

/** A portfolio of 10 AAPL bought at 100. */
export const AAPL_PORTFOLIO: Portfolio = {
  cash_balance: 9000,
  positions_value: 1000,
  total_value: 10000,
  unrealized_pnl: 0,
  positions: [
    {
      ticker: "AAPL",
      quantity: 10,
      avg_cost: 100,
      current_price: 100,
      market_value: 1000,
      unrealized_pnl: 0,
      unrealized_pnl_percent: 0,
    },
  ],
};

type Reply = { status?: number; body: unknown };

/** Replaces fetch and EventSource. Change its fields to change what the server returns. */
export class FakeServer {
  watchlist: WatchlistEntry[] = ["AAPL", "TSLA"].map((ticker) => ({
    ticker,
    price: 100,
    day_change_percent: 0,
  }));
  portfolio = EMPTY_PORTFOLIO;
  messages: ChatMessage[] = [];
  requests: { method: string; path: string; body: unknown }[] = [];
  /** Replies for specific requests, e.g. "POST /api/chat" */
  replies: Record<string, () => Reply | Promise<Reply>> = {};

  install() {
    FakeEventSource.instances = [];
    vi.stubGlobal("EventSource", FakeEventSource);
    vi.stubGlobal("fetch", async (path: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const body = init.body ? JSON.parse(init.body as string) : undefined;
      this.requests.push({ method, path, body });
      const custom = this.replies[`${method} ${path}`];
      const reply = custom ? await custom() : { body: this.default(method, path, body) };
      return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
    });
    return this;
  }

  private default(method: string, path: string, body?: { ticker?: string }): unknown {
    if (path.startsWith("/api/watchlist")) {
      if (method === "POST") {
        const entry = { ticker: body!.ticker!.toUpperCase(), price: 50, day_change_percent: 0 };
        this.watchlist = [...this.watchlist, entry];
      }
      if (method === "DELETE") {
        this.watchlist = this.watchlist.filter((e) => !path.endsWith(`/${e.ticker}`));
      }
      return { tickers: this.watchlist };
    }
    if (path.startsWith("/api/portfolio/history")) {
      return { snapshots: [{ recorded_at: "2026-12-31T06:00:00Z", total_value: 10000 }] };
    }
    if (path === "/api/portfolio") return this.portfolio;
    if (path === "/api/chat") return { messages: this.messages };
    throw new Error(`Unexpected request: ${method} ${path}`);
  }
}
