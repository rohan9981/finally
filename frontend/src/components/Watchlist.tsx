import { useState } from "react";
import { errorMessage } from "@/lib/api";
import { profitText } from "@/lib/colors";
import { money, percent } from "@/lib/format";
import type { Point, PriceUpdate, Prices, WatchlistEntry } from "@/lib/types";
import { EmptyState, Panel } from "./Panel";
import { Sparkline } from "./Sparkline";

interface WatchlistProps {
  entries: WatchlistEntry[];
  loading: boolean;
  prices: Prices;
  history: Record<string, Point[]>;
  selected: string | undefined;
  onSelect: (ticker: string) => void;
  onAdd: (ticker: string) => Promise<void>;
  onRemove: (ticker: string) => Promise<void>;
}

export function Watchlist(props: WatchlistProps) {
  const { entries, loading, prices, history, selected, onSelect, onAdd, onRemove } = props;
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function run(action: Promise<void>, onDone?: () => void) {
    setError(null);
    try {
      await action;
      onDone?.();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Panel name="Watchlist" className="max-lg:max-h-96">
      {entries.length === 0 && !loading ? (
        <EmptyState>Your watchlist is empty. Add a ticker below to follow its price.</EmptyState>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {entries.map((entry) => (
            <Row
              key={entry.ticker}
              entry={entry}
              update={prices[entry.ticker]}
              points={history[entry.ticker] ?? []}
              selected={entry.ticker === selected}
              onSelect={() => onSelect(entry.ticker)}
              onRemove={() => run(onRemove(entry.ticker))}
            />
          ))}
        </ul>
      )}
      <form
        className="border-t border-line p-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim()) void run(onAdd(draft), () => setDraft(""));
        }}
      >
        <div className="flex gap-2">
          <input
            aria-label="Add ticker"
            placeholder="Add ticker"
            value={draft}
            maxLength={8}
            autoComplete="off"
            onChange={(event) => setDraft(event.target.value.toUpperCase())}
            className="min-w-0 flex-1 rounded border border-line bg-ground px-2 py-1 text-sm placeholder:text-dim"
          />
          <button
            type="submit"
            className="rounded bg-submit px-3 py-1 text-sm text-white hover:bg-submit-hover"
          >
            Add
          </button>
        </div>
        {error && (
          <p role="alert" className="pt-1 text-sm text-loss">
            {error}
          </p>
        )}
      </form>
    </Panel>
  );
}

interface RowProps {
  entry: WatchlistEntry;
  update: PriceUpdate | undefined;
  points: Point[];
  selected: boolean;
  onSelect: () => void;
  onRemove: () => void;
}

function Row({ entry, update, points, selected, onSelect, onRemove }: RowProps) {
  const { ticker } = entry;
  const dayChange = update?.day_change_percent ?? entry.day_change_percent;
  const flash = !update || update.direction === "flat" ? "" : `flash-${update.direction}`;
  return (
    <li
      className={`group flex items-center border-l-2 pr-1 hover:bg-raised ${
        selected ? "border-accent bg-raised" : "border-transparent"
      }`}
    >
      <button
        type="button"
        aria-label={`Show ${ticker}`}
        aria-pressed={selected}
        onClick={onSelect}
        className="grid min-w-0 flex-1 grid-cols-[3.25rem_1fr_4.5rem_3.75rem] items-center gap-2 py-2 pl-2.5 text-left text-sm"
      >
        <span className="font-semibold">{ticker}</span>
        <Sparkline points={points} />
        <span key={update?.timestamp} className={`rounded-sm px-1 text-right ${flash}`}>
          {money(update?.price ?? entry.price)}
        </span>
        <span className={`text-right ${profitText(dayChange)}`}>{percent(dayChange)}</span>
      </button>
      <button
        type="button"
        aria-label={`Remove ${ticker} from watchlist`}
        title="Remove"
        onClick={onRemove}
        className="px-1.5 text-dim opacity-0 group-hover:opacity-100 hover:text-ink focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
      >
        ×
      </button>
    </li>
  );
}
