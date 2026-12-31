import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "./api";
import type { Portfolio, Side, Snapshot, Trade, WatchlistEntry } from "./types";

const HISTORY_REFRESH_MS = 30_000; // How often the server records a snapshot

/** The watchlist, portfolio and value history. Reloads each time `connections` changes. */
export function useAccount(connections: number) {
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>([]);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    Promise.all([api.watchlist(), api.portfolio(), api.history()]).then(
      ([tickers, latest, history]) => {
        setWatchlist(tickers);
        setPortfolio(latest);
        setSnapshots(history);
        setError(null);
      },
      (e) => setError(errorMessage(e)),
    );
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh, connections]);

  useEffect(() => {
    const timer = setInterval(() => {
      // A missed refresh is harmless; the connection indicator shows a lost server
      api.history().then(setSnapshots, () => {});
    }, HISTORY_REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  async function trade(ticker: string, quantity: number, side: Side): Promise<Trade> {
    try {
      const result = await api.trade(ticker, quantity, side);
      setPortfolio(result.portfolio);
      return result.trade;
    } finally {
      // Even a rejected buy adds the ticker to the watchlist
      refresh();
    }
  }

  return {
    watchlist,
    portfolio,
    snapshots,
    error,
    refresh,
    trade,
    watch: async (ticker: string) => setWatchlist(await api.watch(ticker)),
    unwatch: async (ticker: string) => setWatchlist(await api.unwatch(ticker)),
  };
}
