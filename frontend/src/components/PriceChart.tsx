import { profitText } from "@/lib/colors";
import { money, percent } from "@/lib/format";
import type { Point, PriceUpdate } from "@/lib/types";
import { EmptyState } from "./Panel";
import { TimeChart } from "./TimeChart";

interface PriceChartProps {
  ticker: string | undefined;
  update: PriceUpdate | undefined;
  points: Point[];
}

export function PriceChart({ ticker, update, points }: PriceChartProps) {
  return (
    <section
      aria-label="Price chart"
      className="flex min-h-0 min-w-0 flex-col bg-panel max-lg:h-80"
    >
      {ticker && (
        <div className="flex items-baseline gap-4 px-3 pt-2">
          <h2 className="text-3xl font-semibold">{ticker}</h2>
          <span className="text-3xl">{money(update?.price)}</span>
          <span className={profitText(update?.day_change_percent)}>
            {percent(update?.day_change_percent)} today
          </span>
        </div>
      )}
      {ticker && points.length > 1 ? (
        <TimeChart points={points} label={`${ticker} price since this page was opened`} seconds />
      ) : (
        <EmptyState>
          {ticker ? `Waiting for ${ticker} prices…` : "Pick a ticker to see its price here."}
        </EmptyState>
      )}
    </section>
  );
}
