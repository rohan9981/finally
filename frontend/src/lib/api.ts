import type { ChatMessage, Portfolio, Side, Snapshot, Trade, WatchlistEntry } from "./types";

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      ...(body !== undefined && {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw new Error("Can't reach the server. Check that it's running.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new Error(data?.error ?? `The server had a problem (status ${response.status}).`);
  }
  return data;
}

type WatchlistReply = { tickers: WatchlistEntry[] };

export const api = {
  portfolio: () => request<Portfolio>("/api/portfolio"),
  history: async () =>
    (await request<{ snapshots: Snapshot[] }>("/api/portfolio/history")).snapshots,
  trade: (ticker: string, quantity: number, side: Side) =>
    request<{ trade: Trade; portfolio: Portfolio }>("/api/portfolio/trade", "POST", {
      ticker,
      quantity,
      side,
    }),
  watchlist: async () => (await request<WatchlistReply>("/api/watchlist")).tickers,
  watch: async (ticker: string) =>
    (await request<WatchlistReply>("/api/watchlist", "POST", { ticker })).tickers,
  unwatch: async (ticker: string) =>
    (await request<WatchlistReply>(`/api/watchlist/${encodeURIComponent(ticker)}`, "DELETE"))
      .tickers,
  messages: async () => (await request<{ messages: ChatMessage[] }>("/api/chat")).messages,
  chat: (message: string) => request<ChatMessage>("/api/chat", "POST", { message }),
};

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}
