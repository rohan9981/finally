import type { Point } from "@/lib/types";

const WIDTH = 72;
const HEIGHT = 20;
const POINTS = 120;

/** A tiny price line. Plain SVG, since many of these redraw twice a second. */
export function Sparkline({ points }: { points: Point[] }) {
  const recent = points.slice(-POINTS);
  const values = recent.map((point) => point.value);
  const low = Math.min(...values);
  const range = Math.max(...values) - low || 1;
  const line = values
    .map((value, i) => {
      const x = (i / Math.max(values.length - 1, 1)) * WIDTH;
      const y = HEIGHT - 2 - ((value - low) / range) * (HEIGHT - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg aria-hidden width={WIDTH} height={HEIGHT}>
      {recent.length > 1 && (
        <polyline points={line} fill="none" stroke="var(--color-primary)" strokeWidth={1.5} />
      )}
    </svg>
  );
}
