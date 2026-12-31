/** Shapes of the backend's responses, specified in planning/PLAN.md section 8. */

export interface PriceUpdate {
  ticker: string;
  price: number;
  previous_price: number;
  timestamp: number; // Unix seconds
  change: number;
  change_percent: number;
  direction: "up" | "down" | "flat";
  day_change_percent: number;
}

export type Prices = Record<string, PriceUpdate>;

export interface Position {
  ticker: string;
  quantity: number;
  avg_cost: number;
  current_price: number | null;
  market_value: number;
  unrealized_pnl: number;
  unrealized_pnl_percent: number;
}

export interface Portfolio {
  cash_balance: number;
  positions_value: number;
  total_value: number;
  unrealized_pnl: number;
  positions: Position[];
}

export interface WatchlistEntry {
  ticker: string;
  price: number | null;
  day_change_percent: number | null;
}

export interface Snapshot {
  recorded_at: string;
  total_value: number;
}

export type Side = "buy" | "sell";

export interface Trade {
  ticker: string;
  side: Side;
  quantity: number;
  price: number;
  executed_at: string;
}

interface ActionResult {
  ticker: string;
  status: "executed" | "failed";
  error: string | null;
}

export interface TradeResult extends ActionResult {
  side: Side;
  quantity: number;
  price: number | null;
}

export interface WatchlistResult extends ActionResult {
  action: "add" | "remove";
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  created_at: string;
  trades: TradeResult[];
  watchlist_changes: WatchlistResult[];
}

/** One point of a chart: time in milliseconds, and a value. */
export interface Point {
  time: number;
  value: number;
}
