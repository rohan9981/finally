import type { ReactNode } from "react";

interface PanelProps {
  name: string;
  /** Extra content on the title row */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A titled region of the workstation. */
export function Panel({ name, aside, className = "", children }: PanelProps) {
  return (
    <section aria-label={name} className={`flex min-h-0 min-w-0 flex-col bg-panel ${className}`}>
      <div className="flex h-9 shrink-0 items-center justify-between px-3">
        <h2 className="text-sm font-medium text-dim">{name}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="flex flex-1 items-center justify-center px-6 pb-6 text-center text-sm text-dim">
      {children}
    </p>
  );
}
