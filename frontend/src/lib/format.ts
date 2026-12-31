const NONE = "—";

const decimals = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const shares = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });

/** The sign to show, ignoring amounts that would display as zero. */
function sign(value: number): string {
  if (Math.abs(value) < 0.005) return "";
  return value > 0 ? "+" : "−";
}

export function money(value: number | null | undefined): string {
  return value == null ? NONE : `$${decimals.format(value)}`;
}

export function signedMoney(value: number): string {
  return `${sign(value)}$${decimals.format(Math.abs(value))}`;
}

export function percent(value: number | null | undefined): string {
  return value == null ? NONE : `${sign(value)}${decimals.format(Math.abs(value))}%`;
}

export function quantity(value: number): string {
  return shares.format(value);
}

export function clock(time: number, seconds = true): string {
  return new Date(time).toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    ...(seconds && { second: "2-digit" }),
  });
}
