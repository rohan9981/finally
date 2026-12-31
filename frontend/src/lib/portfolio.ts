import type { Portfolio, Position, Prices } from "./types";

const sum = (positions: Position[], key: "market_value" | "unrealized_pnl") =>
  positions.reduce((total, position) => total + position[key], 0);

/** The last portfolio from the server, revalued at the streamed prices. */
export function livePortfolio(portfolio: Portfolio, prices: Prices): Portfolio {
  const positions = portfolio.positions.map((position) => {
    const price = prices[position.ticker]?.price;
    if (price === undefined) return position;
    const cost = position.quantity * position.avg_cost;
    const value = position.quantity * price;
    return {
      ...position,
      current_price: price,
      market_value: value,
      unrealized_pnl: value - cost,
      unrealized_pnl_percent: cost ? ((value - cost) / cost) * 100 : 0,
    };
  });
  const positionsValue = sum(positions, "market_value");
  return {
    cash_balance: portfolio.cash_balance,
    positions_value: positionsValue,
    total_value: portfolio.cash_balance + positionsValue,
    unrealized_pnl: sum(positions, "unrealized_pnl"),
    positions,
  };
}
