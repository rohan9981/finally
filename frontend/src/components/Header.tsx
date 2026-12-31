import { profitText } from "@/lib/colors";
import { money, signedMoney } from "@/lib/format";
import type { Portfolio } from "@/lib/types";
import type { ConnectionStatus } from "@/lib/usePriceStream";

const STATUS = {
  connected: { label: "Connected", dot: "bg-gain" },
  reconnecting: { label: "Reconnecting", dot: "bg-accent" },
  disconnected: { label: "Disconnected", dot: "bg-loss" },
};

interface HeaderProps {
  portfolio: Portfolio | null;
  status: ConnectionStatus;
  chatOpen: boolean;
  onOpenChat: () => void;
}

export function Header({ portfolio, status, chatOpen, onOpenChat }: HeaderProps) {
  const { label, dot } = STATUS[status];
  const profit = portfolio?.unrealized_pnl;
  return (
    <header className="flex flex-wrap items-center gap-x-8 gap-y-1 bg-panel px-3 py-2">
      <h1 className="text-xl font-semibold">
        Fin<span className="text-accent">Ally</span>
      </h1>
      <dl className="flex flex-wrap items-baseline gap-x-8 gap-y-1">
        <div className="flex items-baseline gap-2">
          <dt className="text-sm text-dim">Total value</dt>
          <dd data-testid="total-value" className="text-xl font-semibold">
            {money(portfolio?.total_value)}
          </dd>
        </div>
        <div className="flex items-baseline gap-2">
          <dt className="text-sm text-dim">Cash</dt>
          <dd data-testid="cash">{money(portfolio?.cash_balance)}</dd>
        </div>
        <div className="flex items-baseline gap-2">
          <dt className="text-sm text-dim">Unrealized P&amp;L</dt>
          <dd className={profitText(profit)}>
            {profit === undefined ? money(null) : signedMoney(profit)}
          </dd>
        </div>
      </dl>
      <div className="ml-auto flex items-center gap-4 text-sm">
        <span className="flex items-center gap-2 text-dim">
          <span aria-hidden className={`size-2 rounded-full ${dot}`} />
          <span data-testid="connection" role="status">
            {label}
          </span>
        </span>
        {!chatOpen && (
          <button
            type="button"
            onClick={onOpenChat}
            className="rounded bg-submit px-3 py-1 text-white hover:bg-submit-hover"
          >
            Open chat
          </button>
        )}
      </div>
    </header>
  );
}
