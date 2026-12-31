import { describe, expect, it } from "vitest";
import { AAPL_PORTFOLIO } from "@/test/fakeServer";
import { priceDomain } from "./axis";
import { profitColor } from "./colors";
import { money, percent, quantity, signedMoney } from "./format";
import { livePortfolio } from "./portfolio";
import type { PriceUpdate } from "./types";

describe("format", () => {
  it("formats money, using a dash when there is no price", () => {
    expect(money(1234.5)).toBe("$1,234.50");
    expect(money(null)).toBe("—");
  });
  it("always shows the sign of a gain or loss", () => {
    expect(signedMoney(15)).toBe("+$15.00");
    expect(signedMoney(-15)).toBe("−$15.00");
    expect(percent(0.789)).toBe("+0.79%");
    expect(percent(-2)).toBe("−2.00%");
    expect(percent(null)).toBe("—");
  });
  it("shows no sign for amounts that round to zero", () => {
    expect(signedMoney(-0.001)).toBe("$0.00");
    expect(percent(-0.001)).toBe("0.00%");
  });
  it("trims share quantities", () => {
    expect(quantity(10)).toBe("10");
    expect(quantity(0.30000000000000004)).toBe("0.3");
  });
});

describe("livePortfolio", () => {
  const priced = (price: number) => ({ AAPL: { price } as PriceUpdate });

  it("revalues positions and totals at live prices", () => {
    const live = livePortfolio(AAPL_PORTFOLIO, priced(110));
    expect(live.positions[0]).toMatchObject({
      current_price: 110,
      market_value: 1100,
      unrealized_pnl: 100,
      unrealized_pnl_percent: 10,
    });
    expect(live).toMatchObject({ total_value: 10100, positions_value: 1100, unrealized_pnl: 100 });
  });
  it("keeps the server's values when there is no live price", () => {
    expect(livePortfolio(AAPL_PORTFOLIO, {})).toEqual(AAPL_PORTFOLIO);
  });
});

describe("profitColor", () => {
  it("is neutral at zero and strongest at five percent or more", () => {
    expect(profitColor(0)).toBe("rgb(45, 55, 69)");
    expect(profitColor(5)).toBe(profitColor(50));
    expect(profitColor(2)).not.toBe(profitColor(-2));
  });
});

describe("priceDomain", () => {
  it("leaves room for distinct cent labels when prices barely move", () => {
    expect(priceDomain([190.044, 190.05])).toEqual([190.04, 190.08]);
    expect(priceDomain([10000, 10000])).toEqual([9999.98, 10000.02]);
  });
  it("lets the chart choose for normal ranges", () => {
    expect(priceDomain([190, 195])).toEqual(["auto", "auto"]);
  });
});
