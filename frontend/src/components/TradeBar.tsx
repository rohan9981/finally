import { useState } from "react";
import { errorMessage } from "@/lib/api";
import { describeTrade } from "@/lib/describe";
import { money } from "@/lib/format";
import type { Side, Trade } from "@/lib/types";

const FIELD = "rounded border border-line bg-ground px-2 py-1";

interface TradeBarProps {
  ticker: string;
  onTickerChange: (ticker: string) => void;
  price: number | undefined;
  onTrade: (ticker: string, quantity: number, side: Side) => Promise<Trade>;
}

export function TradeBar({ ticker, onTickerChange, price, onTrade }: TradeBarProps) {
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const quantity = Number(amount);
  const ready = ticker.trim() !== "" && Number.isFinite(quantity) && quantity > 0 && !busy;

  async function trade(side: Side) {
    setBusy(true);
    setResult(null);
    try {
      const filled = await onTrade(ticker, quantity, side);
      setResult({ ok: true, text: describeTrade(filled) });
      setAmount("");
    } catch (e) {
      setResult({ ok: false, text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Trade" className="bg-panel">
      {/* Enter does nothing: a trade is instant, so it takes a deliberate click */}
      <form
        onSubmit={(event) => event.preventDefault()}
        className="flex min-h-13 flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 text-sm"
      >
        <label className="flex items-center gap-2 text-dim">
          Ticker
          <input
            value={ticker}
            maxLength={8}
            autoComplete="off"
            onChange={(event) => onTickerChange(event.target.value.toUpperCase())}
            className={`${FIELD} w-20 font-semibold text-ink`}
          />
        </label>
        <label className="flex items-center gap-2 text-dim">
          Quantity
          <input
            type="number"
            min="0"
            step="any"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className={`${FIELD} w-24 text-ink`}
          />
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!ready}
            onClick={() => trade("buy")}
            className="rounded border border-submit bg-submit px-5 py-1 font-medium text-white enabled:hover:bg-submit-hover disabled:opacity-50"
          >
            Buy
          </button>
          <button
            type="button"
            disabled={!ready}
            onClick={() => trade("sell")}
            className="rounded border border-submit-hover px-5 py-1 font-medium enabled:hover:bg-submit disabled:opacity-50"
          >
            Sell
          </button>
        </div>
        {result ? (
          <p role={result.ok ? "status" : "alert"} className={result.ok ? "" : "text-loss"}>
            {result.text}
          </p>
        ) : (
          quantity > 0 &&
          price !== undefined && <p className="text-dim">About {money(quantity * price)}</p>
        )}
      </form>
    </section>
  );
}
