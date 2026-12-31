"use client";

import { useState } from "react";
import { livePortfolio } from "@/lib/portfolio";
import { useAccount } from "@/lib/useAccount";
import { useChat } from "@/lib/useChat";
import { usePriceStream } from "@/lib/usePriceStream";
import { Chat } from "./Chat";
import { Header } from "./Header";
import { Heatmap } from "./Heatmap";
import { Positions } from "./Positions";
import { PriceChart } from "./PriceChart";
import { TradeBar } from "./TradeBar";
import { ValueChart } from "./ValueChart";
import { Watchlist } from "./Watchlist";

export function Terminal() {
  const { prices, history, status, connections } = usePriceStream();
  const account = useAccount(connections);
  const chat = useChat(connections, account.refresh);
  const [picked, setPicked] = useState<string | null>(null);
  const [typedTicker, setTypedTicker] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(true);

  const portfolio = account.portfolio && livePortfolio(account.portfolio, prices);
  const positions = portfolio?.positions ?? [];
  const known = [...account.watchlist, ...positions].map((entry) => entry.ticker);
  const selected = picked && known.includes(picked) ? picked : known[0];
  const tradeTicker = typedTicker ?? selected ?? "";

  const lastUpdate = Math.max(0, ...Object.values(prices).map((update) => update.timestamp));
  const now =
    portfolio && lastUpdate ? { time: lastUpdate * 1000, value: portfolio.total_value } : undefined;

  function select(ticker: string) {
    setPicked(ticker);
    setTypedTicker(null);
  }

  return (
    <div className="flex min-h-dvh flex-col gap-px bg-line lg:h-dvh">
      <Header
        portfolio={portfolio}
        status={status}
        chatOpen={chatOpen}
        onOpenChat={() => setChatOpen(true)}
      />
      {account.error && (
        <p role="alert" className="bg-panel px-3 py-2 text-sm text-loss">
          {account.error}
        </p>
      )}
      <main
        className={`grid min-h-0 flex-1 gap-px ${
          chatOpen
            ? "lg:grid-cols-[19rem_minmax(0,1fr)_20rem]"
            : "lg:grid-cols-[19rem_minmax(0,1fr)]"
        }`}
      >
        <Watchlist
          entries={account.watchlist}
          loading={account.portfolio === null}
          prices={prices}
          history={history}
          selected={selected}
          onSelect={select}
          onAdd={account.watch}
          onRemove={account.unwatch}
        />
        <div className="grid min-h-0 min-w-0 gap-px lg:grid-rows-[minmax(0,5fr)_auto_minmax(0,3fr)_minmax(0,3fr)]">
          <PriceChart
            ticker={selected}
            update={selected ? prices[selected] : undefined}
            points={(selected && history[selected]) || []}
          />
          <TradeBar
            ticker={tradeTicker}
            onTickerChange={setTypedTicker}
            price={prices[tradeTicker]?.price}
            onTrade={account.trade}
          />
          <div className="grid min-h-0 gap-px md:grid-cols-2">
            <ValueChart snapshots={account.snapshots} now={now} />
            <Heatmap positions={positions} onSelect={select} />
          </div>
          <Positions positions={positions} onSelect={select} />
        </div>
        {chatOpen && (
          <Chat
            messages={chat.messages}
            pending={chat.pending}
            error={chat.error}
            onSend={chat.send}
            onClose={() => setChatOpen(false)}
          />
        )}
      </main>
    </div>
  );
}
