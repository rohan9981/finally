import { useEffect, useRef, useState } from "react";
import { describeTradeResult, describeWatchlistResult } from "@/lib/describe";
import type { ChatMessage } from "@/lib/types";
import { Panel } from "./Panel";

interface ChatProps {
  messages: ChatMessage[];
  pending: string | null;
  error: string | null;
  onSend: (text: string) => Promise<boolean>;
  onClose: () => void;
}

export function Chat({ messages, pending, error, onSend, onClose }: ChatProps) {
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, pending, error]);

  async function send() {
    const text = draft.trim();
    if (!text || pending !== null) return;
    setDraft("");
    if (!(await onSend(text))) setDraft((current) => current || text);
  }

  return (
    <Panel
      name="Chat"
      className="max-lg:h-[32rem]"
      aside={
        <button type="button" onClick={onClose} className="text-sm text-dim hover:text-ink">
          Close chat
        </button>
      }
    >
      <div
        ref={log}
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pb-3 text-sm leading-relaxed"
      >
        {messages.length === 0 && pending === null && (
          <p className="text-dim">
            Ask about your portfolio, or tell the assistant what to do. For example, “How
            concentrated am I in tech?” or “Buy 5 AAPL”. It trades right away, with virtual money.
          </p>
        )}
        {messages.map((message, i) => (
          <Message key={i} message={message} />
        ))}
        {pending !== null && (
          <>
            <Question text={pending} />
            <p className="text-dim">Thinking…</p>
          </>
        )}
        {error && (
          <p role="alert" className="text-loss">
            {error}
          </p>
        )}
      </div>
      <form
        className="flex items-end gap-2 border-t border-line p-2"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <textarea
          aria-label="Message"
          placeholder="Ask or instruct"
          rows={2}
          maxLength={4000}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void send();
            }
          }}
          className="min-w-0 flex-1 resize-none rounded border border-line bg-ground px-2 py-1 text-sm placeholder:text-dim"
        />
        <button
          type="submit"
          disabled={pending !== null}
          className="rounded bg-submit px-3 py-1 text-sm text-white enabled:hover:bg-submit-hover disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </Panel>
  );
}

function Question({ text }: { text: string }) {
  return (
    <p className="ml-8 self-end rounded bg-raised px-3 py-1.5 wrap-anywhere whitespace-pre-wrap">
      {text}
    </p>
  );
}

function Message({ message }: { message: ChatMessage }) {
  if (message.role === "user") return <Question text={message.content} />;
  const results = [
    ...message.watchlist_changes.map((r) => ({ ...r, text: describeWatchlistResult(r) })),
    ...message.trades.map((r) => ({ ...r, text: describeTradeResult(r) })),
  ];
  return (
    <div>
      <p className="wrap-anywhere whitespace-pre-wrap">{message.content}</p>
      {results.length > 0 && (
        <ul className="mt-1.5 flex flex-col gap-1">
          {results.map((result, i) => (
            <li
              key={i}
              className={`border-l-2 pl-2 ${
                result.status === "executed" ? "border-gain" : "border-loss text-loss"
              }`}
            >
              {result.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
