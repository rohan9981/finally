import { profitText } from "@/lib/colors";
import { money, percent, quantity, signedMoney } from "@/lib/format";
import type { Position } from "@/lib/types";
import { EmptyState, Panel } from "./Panel";

const COLUMNS = ["Ticker", "Quantity", "Avg cost", "Price", "Value", "P&L", "Change"];

interface PositionsProps {
  positions: Position[];
  onSelect: (ticker: string) => void;
}

export function Positions({ positions, onSelect }: PositionsProps) {
  return (
    <Panel name="Positions" className="max-lg:min-h-48">
      {positions.length === 0 ? (
        <EmptyState>No positions yet. Enter a quantity above and choose Buy.</EmptyState>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full text-right text-sm">
            <thead className="sticky top-0 bg-panel text-dim">
              <tr>
                {COLUMNS.map((column) => (
                  <th key={column} className="px-3 py-1 font-normal first:text-left">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {positions.map((position) => (
                <tr key={position.ticker} className="border-t border-line hover:bg-raised">
                  <td className="px-3 py-1.5 text-left font-semibold">
                    <button type="button" onClick={() => onSelect(position.ticker)}>
                      {position.ticker}
                    </button>
                  </td>
                  <td className="px-3">{quantity(position.quantity)}</td>
                  <td className="px-3">{money(position.avg_cost)}</td>
                  <td className="px-3">{money(position.current_price)}</td>
                  <td className="px-3">{money(position.market_value)}</td>
                  <td className={`px-3 ${profitText(position.unrealized_pnl)}`}>
                    {signedMoney(position.unrealized_pnl)}
                  </td>
                  <td className={`px-3 ${profitText(position.unrealized_pnl_percent)}`}>
                    {percent(position.unrealized_pnl_percent)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
