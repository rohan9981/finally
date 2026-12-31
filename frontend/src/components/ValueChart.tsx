import type { Point, Snapshot } from "@/lib/types";
import { EmptyState, Panel } from "./Panel";
import { TimeChart } from "./TimeChart";

interface ValueChartProps {
  snapshots: Snapshot[];
  /** The value right now, drawn after the recorded ones */
  now: Point | undefined;
}

export function ValueChart({ snapshots, now }: ValueChartProps) {
  const points = snapshots.map((snapshot) => ({
    time: Date.parse(snapshot.recorded_at),
    value: snapshot.total_value,
  }));
  if (now && now.time > (points.at(-1)?.time ?? 0)) points.push(now);
  return (
    <Panel
      name="Portfolio value"
      aside={<span className="text-sm text-dim">Last 24 hours</span>}
      className="max-lg:h-64"
    >
      {points.length > 1 ? (
        <TimeChart points={points} label="Total portfolio value over the last 24 hours" />
      ) : (
        <EmptyState>Your portfolio value will be charted here.</EmptyState>
      )}
    </Panel>
  );
}
