type Rgb = [number, number, number];

const NEUTRAL: Rgb = [45, 55, 69];
const GAIN: Rgb = [24, 122, 78];
const LOSS: Rgb = [170, 52, 62];
const FULL_STRENGTH_PERCENT = 5;

/** Background for a gain or loss: gray at zero, full color from 5% either way. */
export function profitColor(percent: number): string {
  const strength = Math.min(Math.abs(percent) / FULL_STRENGTH_PERCENT, 1);
  const target = percent >= 0 ? GAIN : LOSS;
  const mixed = NEUTRAL.map((from, i) => Math.round(from + (target[i] - from) * strength));
  return `rgb(${mixed.join(", ")})`;
}

/** Text color class for a gain or loss. */
export function profitText(value: number | null | undefined): string {
  if (value == null || Math.abs(value) < 0.005) return "text-dim";
  return value > 0 ? "text-gain" : "text-loss";
}
