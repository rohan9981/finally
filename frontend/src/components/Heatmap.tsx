import { ResponsiveContainer, Treemap, type TreemapNode } from "recharts";
import { profitColor } from "@/lib/colors";
import { money, percent, signedMoney } from "@/lib/format";
import type { Position } from "@/lib/types";
import { EmptyState, Panel } from "./Panel";

interface HeatmapProps {
  positions: Position[];
  onSelect: (ticker: string) => void;
}

/** Positions sized by value and colored by profit or loss. */
export function Heatmap({ positions, onSelect }: HeatmapProps) {
  const byTicker = new Map(positions.map((position) => [position.ticker, position]));
  const data = positions.map(({ ticker, market_value }) => ({ name: ticker, size: market_value }));

  function renderCell({ depth, name, x, y, width, height }: TreemapNode) {
    const position = byTicker.get(name);
    if (depth !== 1 || !position) return <g />;
    const change = percent(position.unrealized_pnl_percent);
    const middle = { x: x + width / 2, textAnchor: "middle" as const, fill: "var(--color-white)" };
    return (
      <g onClick={() => onSelect(name)} className="cursor-pointer">
        <title>
          {`${name}: ${money(position.market_value)}, ${signedMoney(position.unrealized_pnl)} (${change})`}
        </title>
        <rect
          x={x + 1}
          y={y + 1}
          width={Math.max(width - 2, 0)}
          height={Math.max(height - 2, 0)}
          rx={2}
          fill={profitColor(position.unrealized_pnl_percent)}
        />
        {width > 44 && height > 22 && (
          <text {...middle} y={y + height / 2 + (height > 40 ? -2 : 5)} fontSize={15} fontWeight={600}>
            {name}
          </text>
        )}
        {width > 52 && height > 40 && (
          <text {...middle} y={y + height / 2 + 15} fontSize={13}>
            {change}
          </text>
        )}
      </g>
    );
  }

  return (
    <Panel name="Heatmap" className="max-lg:h-64">
      {positions.length === 0 ? (
        <EmptyState>
          Buy shares to see them here, sized by value and colored by gain or loss.
        </EmptyState>
      ) : (
        <div className="min-h-0 flex-1 px-2 pb-2">
          <ResponsiveContainer width="100%" height="100%">
            <Treemap
              data={data}
              dataKey="size"
              nameKey="name"
              isAnimationActive={false}
              content={renderCell}
            />
          </ResponsiveContainer>
        </div>
      )}
    </Panel>
  );
}
