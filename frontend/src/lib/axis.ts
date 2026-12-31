type Domain = [number, number] | ["auto", "auto"];

/**
 * The axis range for a set of prices. Charts normally choose their own, but within a few
 * cents their labels would repeat, so use a range that divides into whole cents.
 */
export function priceDomain(values: number[]): Domain {
  const low = Math.min(...values);
  const high = Math.max(...values);
  if (high - low >= 0.1) return ["auto", "auto"];
  if (high === low) return [toCents(low - 0.02), toCents(low + 0.02)];
  const start = Math.floor(low * 100 + 1e-6) / 100;
  const steps = Math.ceil((high - start) / 0.04 - 1e-6);
  return [start, toCents(start + steps * 0.04)];
}

function toCents(value: number): number {
  return Math.round(value * 100) / 100;
}
