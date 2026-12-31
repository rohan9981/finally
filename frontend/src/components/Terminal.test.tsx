import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AAPL_PORTFOLIO, FakeEventSource, FakeServer } from "@/test/fakeServer";
import { Terminal } from "./Terminal";

let server: FakeServer;
beforeEach(() => {
  server = new FakeServer().install();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const region = (name: string) => within(screen.getByRole("region", { name }));

async function start() {
  render(<Terminal />);
  await region("Watchlist").findByText("AAPL");
  await waitFor(() => expect(screen.getByTestId("cash")).toHaveTextContent("$"));
  FakeEventSource.latest.open();
  return userEvent.setup();
}

describe("watchlist", () => {
  it("shows live prices and flashes them by direction", async () => {
    await start();
    FakeEventSource.latest.send({ AAPL: [101, 100], TSLA: [249, 250] });
    expect(region("Watchlist").getByText("$101.00")).toHaveClass("flash-up");
    expect(region("Watchlist").getByText("$249.00")).toHaveClass("flash-down");
    expect(region("Watchlist").getAllByText("+1.50%")).toHaveLength(2);
  });

  it("ignores streamed tickers that are held but not watched", async () => {
    await start();
    FakeEventSource.latest.send({ AAPL: [101, 100], NFLX: [600, 600] });
    expect(region("Watchlist").queryByText("NFLX")).not.toBeInTheDocument();
  });

  it("adds and removes tickers", async () => {
    const user = await start();
    await user.type(region("Watchlist").getByLabelText("Add ticker"), "pypl{Enter}");
    expect(await region("Watchlist").findByText("PYPL")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove PYPL from watchlist" }));
    await waitFor(() => expect(region("Watchlist").queryByText("PYPL")).not.toBeInTheDocument());
  });

  it("shows why a ticker was refused", async () => {
    server.replies["POST /api/watchlist"] = () => ({ status: 400, body: { error: "Invalid ticker" } });
    const user = await start();
    await user.type(region("Watchlist").getByLabelText("Add ticker"), "123{Enter}");
    expect(await region("Watchlist").findByRole("alert")).toHaveTextContent("Invalid ticker");
  });

  it("selects a ticker for the chart and trade form", async () => {
    const user = await start();
    expect(screen.getByRole("heading", { name: "AAPL" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show TSLA" }));
    expect(screen.getByRole("heading", { name: "TSLA" })).toBeInTheDocument();
    expect(region("Trade").getByLabelText("Ticker")).toHaveValue("TSLA");
  });
});

describe("trading", () => {
  it("buys shares and updates the portfolio", async () => {
    server.replies["POST /api/portfolio/trade"] = () => {
      server.portfolio = AAPL_PORTFOLIO;
      const trade = { ticker: "AAPL", side: "buy", quantity: 10, price: 100, executed_at: "" };
      return { body: { trade, portfolio: AAPL_PORTFOLIO } };
    };
    const user = await start();
    await user.type(region("Trade").getByLabelText("Quantity"), "10");
    await user.click(region("Trade").getByRole("button", { name: "Buy" }));
    expect(await region("Trade").findByRole("status")).toHaveTextContent("Bought 10 AAPL at $100.00");
    expect(server.requests).toContainEqual({
      method: "POST",
      path: "/api/portfolio/trade",
      body: { ticker: "AAPL", quantity: 10, side: "buy" },
    });
    expect(screen.getByTestId("cash")).toHaveTextContent("$9,000.00");
    expect(region("Positions").getByText("AAPL")).toBeInTheDocument();
  });

  it("shows why a trade was rejected", async () => {
    server.replies["POST /api/portfolio/trade"] = () => ({
      status: 400,
      body: { error: "Insufficient shares" },
    });
    const user = await start();
    await user.type(region("Trade").getByLabelText("Quantity"), "10");
    await user.click(region("Trade").getByRole("button", { name: "Sell" }));
    expect(await region("Trade").findByRole("alert")).toHaveTextContent("Insufficient shares");
  });

  it("needs a positive quantity", async () => {
    const user = await start();
    const buy = region("Trade").getByRole("button", { name: "Buy" });
    expect(buy).toBeDisabled();
    await user.type(region("Trade").getByLabelText("Quantity"), "0");
    expect(buy).toBeDisabled();
  });

  it("does not trade when Enter is pressed", async () => {
    const user = await start();
    await user.type(region("Trade").getByLabelText("Quantity"), "10{Enter}");
    expect(server.requests.filter((r) => r.method === "POST")).toHaveLength(0);
  });
});

describe("portfolio", () => {
  it("follows live prices without asking the server again", async () => {
    server.portfolio = AAPL_PORTFOLIO;
    await start();
    const before = server.requests.length;
    FakeEventSource.latest.send({ AAPL: [110, 100], TSLA: [250, 250] });
    expect(screen.getByTestId("total-value")).toHaveTextContent("$10,100.00");
    expect(region("Positions").getByText("+$100.00")).toBeInTheDocument();
    expect(region("Positions").getByText("+10.00%")).toBeInTheDocument();
    expect(region("Heatmap").getByText("AAPL")).toBeInTheDocument();
    expect(server.requests).toHaveLength(before);
  });

  it("explains what to do when there are no positions", async () => {
    await start();
    expect(region("Positions").getByText(/no positions/i)).toBeInTheDocument();
    expect(region("Heatmap").getByText(/buy shares/i)).toBeInTheDocument();
  });
});

describe("chat", () => {
  const reply = {
    role: "assistant",
    content: "I'll place both orders.",
    created_at: "2026-12-31T10:00:00Z",
    trades: [
      { ticker: "AAPL", side: "buy", quantity: 10, status: "executed", price: 100, error: null },
      { ticker: "NVDA", side: "buy", quantity: 500, status: "failed", price: null, error: "Insufficient cash" },
    ],
    watchlist_changes: [{ ticker: "PYPL", action: "add", status: "executed", error: null }],
  };

  it("shows a waiting state, then the reply with the result of each action", async () => {
    let finish = () => {};
    server.replies["POST /api/chat"] = () =>
      new Promise((resolve) => {
        finish = () => resolve({ body: reply });
      });
    const user = await start();
    const chat = region("Chat");
    await user.type(chat.getByLabelText("Message"), "buy some{Enter}");
    expect(chat.getByText("buy some")).toBeInTheDocument();
    expect(chat.getByText("Thinking…")).toBeInTheDocument();
    server.portfolio = AAPL_PORTFOLIO;
    await act(async () => finish());
    expect(await chat.findByText("I'll place both orders.")).toBeInTheDocument();
    expect(chat.queryByText("Thinking…")).not.toBeInTheDocument();
    expect(chat.getByText("Bought 10 AAPL at $100.00")).toBeInTheDocument();
    expect(chat.getByText("Couldn't buy 500 NVDA: Insufficient cash")).toBeInTheDocument();
    expect(chat.getByText("Added PYPL to watchlist")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("cash")).toHaveTextContent("$9,000.00"));
  });

  it("loads earlier messages", async () => {
    server.messages = [
      { role: "user", content: "hello there", created_at: "2026-12-31T10:00:00Z", trades: [], watchlist_changes: [] },
    ];
    await start();
    expect(await region("Chat").findByText("hello there")).toBeInTheDocument();
  });

  it("keeps the message for another try when the AI is unavailable", async () => {
    server.replies["POST /api/chat"] = () => ({ status: 503, body: { error: "AI is unavailable" } });
    const user = await start();
    await user.type(region("Chat").getByLabelText("Message"), "hi{Enter}");
    expect(await region("Chat").findByRole("alert")).toHaveTextContent("AI is unavailable");
    expect(region("Chat").getByLabelText("Message")).toHaveValue("hi");
  });

  it("can be closed and opened again", async () => {
    const user = await start();
    await user.click(screen.getByRole("button", { name: "Close chat" }));
    expect(screen.queryByRole("region", { name: "Chat" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open chat" }));
    expect(screen.getByRole("region", { name: "Chat" })).toBeInTheDocument();
  });
});

describe("connection", () => {
  const status = () => screen.getByTestId("connection").textContent;

  it("turns from reconnecting to disconnected after 10 seconds, and recovers", async () => {
    await start();
    expect(status()).toBe("Connected");
    vi.useFakeTimers();
    FakeEventSource.latest.fail();
    expect(status()).toBe("Reconnecting");
    act(() => void vi.advanceTimersByTime(10_000));
    expect(status()).toBe("Disconnected");
    FakeEventSource.latest.open();
    expect(status()).toBe("Connected");
  });

  it("opens a new stream if the browser gives up", async () => {
    await start();
    vi.useFakeTimers();
    FakeEventSource.latest.fail(FakeEventSource.CLOSED);
    const before = FakeEventSource.instances.length;
    act(() => void vi.advanceTimersByTime(3_000));
    expect(FakeEventSource.instances).toHaveLength(before + 1);
  });

  it("reloads data after reconnecting, in case the server restarted", async () => {
    await start();
    server.portfolio = AAPL_PORTFOLIO;
    FakeEventSource.latest.fail();
    FakeEventSource.latest.open();
    await waitFor(() => expect(screen.getByTestId("cash")).toHaveTextContent("$9,000.00"));
  });

  it("says so when the server can't be reached", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    render(<Terminal />);
    expect(await screen.findByText(/can't reach the server/i)).toBeInTheDocument();
  });
});
