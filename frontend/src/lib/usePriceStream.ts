import { useEffect, useState } from "react";
import type { Point, Prices } from "./types";

export type ConnectionStatus = "connected" | "reconnecting" | "disconnected";

const MAX_POINTS = 600; // Five minutes at two updates a second
const DISCONNECTED_AFTER_MS = 10_000;
const REOPEN_AFTER_MS = 3_000;

interface StreamData {
  prices: Prices;
  /** Prices of each ticker since the page loaded, oldest first */
  history: Record<string, Point[]>;
}

function addPrices(data: StreamData, prices: Prices): StreamData {
  const history: StreamData["history"] = {};
  for (const [ticker, update] of Object.entries(prices)) {
    const points = data.history[ticker] ?? [];
    const time = update.timestamp * 1000;
    const isNew = points.at(-1)?.time !== time;
    history[ticker] = isNew
      ? [...points.slice(1 - MAX_POINTS), { time, value: update.price }]
      : points;
  }
  return { prices, history };
}

/** Live prices from the server. `connections` counts how often the stream has opened. */
export function usePriceStream() {
  const [data, setData] = useState<StreamData>({ prices: {}, history: {} });
  const [status, setStatus] = useState<ConnectionStatus>("reconnecting");
  const [connections, setConnections] = useState(0);

  useEffect(() => {
    let source: EventSource;
    let reopenTimer: ReturnType<typeof setTimeout> | undefined;
    let offlineTimer: ReturnType<typeof setTimeout> | undefined;

    // The browser retries forever without saying so, so decide when to call it disconnected
    function startOfflineTimer() {
      offlineTimer ??= setTimeout(() => setStatus("disconnected"), DISCONNECTED_AFTER_MS);
    }

    function connect() {
      source = new EventSource("/api/stream/prices");
      source.onopen = () => {
        clearTimeout(offlineTimer);
        offlineTimer = undefined;
        setStatus("connected");
        setConnections((count) => count + 1);
      };
      source.onmessage = (event) => {
        const prices: Prices = JSON.parse(event.data);
        setData((current) => addPrices(current, prices));
      };
      source.onerror = () => {
        setStatus((current) => (current === "disconnected" ? current : "reconnecting"));
        startOfflineTimer();
        // After some errors the browser gives up instead of retrying
        if (source.readyState === EventSource.CLOSED) {
          clearTimeout(reopenTimer);
          reopenTimer = setTimeout(connect, REOPEN_AFTER_MS);
        }
      };
    }

    startOfflineTimer();
    connect();
    return () => {
      clearTimeout(offlineTimer);
      clearTimeout(reopenTimer);
      source.close();
    };
  }, []);

  return { ...data, status, connections };
}
