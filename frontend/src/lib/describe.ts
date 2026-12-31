import { money, quantity } from "./format";
import type { Trade, TradeResult, WatchlistResult } from "./types";

type Described = Pick<Trade, "side" | "ticker" | "quantity"> & { price: number | null };

export function describeTrade(trade: Described): string {
  const verb = trade.side === "buy" ? "Bought" : "Sold";
  return `${verb} ${quantity(trade.quantity)} ${trade.ticker} at ${money(trade.price)}`;
}

export function describeTradeResult(result: TradeResult): string {
  return result.status === "executed"
    ? describeTrade(result)
    : `Couldn't ${result.side} ${quantity(result.quantity)} ${result.ticker}: ${result.error}`;
}

export function describeWatchlistResult(result: WatchlistResult): string {
  if (result.status === "failed") {
    return `Couldn't ${result.action} ${result.ticker}: ${result.error}`;
  }
  return result.action === "add"
    ? `Added ${result.ticker} to watchlist`
    : `Removed ${result.ticker} from watchlist`;
}
