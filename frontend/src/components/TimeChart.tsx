import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { priceDomain } from "@/lib/axis";
import { clock, money } from "@/lib/format";
import type { Point } from "@/lib/types";

const AXIS = { fill: "var(--color-dim)", fontSize: 12 };

interface TimeChartProps {
  points: Point[];
  label: string;
  /** Show seconds on the time axis, for charts spanning a few minutes */
  seconds?: boolean;
}

/** A line of dollar values over time, with a dashed marker at the latest one. */
export function TimeChart({ points, label, seconds = false }: TimeChartProps) {
  return (
    <div role="img" aria-label={label} className="min-h-0 flex-1 pb-1">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 4, bottom: 0, left: 12 }}>
          <CartesianGrid stroke="var(--color-line)" strokeOpacity={0.6} vertical={false} />
          <XAxis
            dataKey="time"
            type="number"
            scale="time"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(time: number) => clock(time, seconds)}
            tick={AXIS}
            tickLine={false}
            axisLine={{ stroke: "var(--color-line)" }}
            minTickGap={60}
          />
          <YAxis
            orientation="right"
            domain={priceDomain(points.map((point) => point.value))}
            tickFormatter={(value: number) => money(value)}
            tick={AXIS}
            tickLine={false}
            axisLine={false}
            width={76}
          />
          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: "var(--color-dim)", strokeWidth: 1 }}
            content={({ active, payload }) => {
              const point: Point | undefined = payload?.[0]?.payload;
              return active && point ? (
                <div className="rounded border border-line bg-raised px-2 py-1 text-sm">
                  <span className="font-semibold">{money(point.value)}</span>{" "}
                  <span className="text-dim">{clock(point.time)}</span>
                </div>
              ) : null;
            }}
          />
          <ReferenceLine
            y={points.at(-1)?.value}
            stroke="var(--color-accent)"
            strokeDasharray="2 4"
          />
          <Line
            dataKey="value"
            stroke="var(--color-primary)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, stroke: "var(--color-panel)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
