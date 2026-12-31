import { useEffect, useRef, useState } from "react";
import { api, errorMessage } from "./api";
import type { ChatMessage } from "./types";

/** The conversation with the assistant. Calls `onActions` after it trades or edits the watchlist. */
export function useChat(connections: number, onActions: () => void) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    api.messages().then(
      (earlier) => {
        if (loaded.current) return;
        loaded.current = true;
        setMessages((current) => [...earlier, ...current]);
      },
      () => {}, // Tried again on the next connection
    );
  }, [connections]);

  /** Returns false if the message could not be answered. */
  async function send(text: string): Promise<boolean> {
    setPending(text);
    setError(null);
    try {
      const reply = await api.chat(text);
      const question: ChatMessage = {
        role: "user",
        content: text,
        created_at: reply.created_at,
        trades: [],
        watchlist_changes: [],
      };
      setMessages((current) => [...current, question, reply]);
      if (reply.trades.length || reply.watchlist_changes.length) onActions();
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setPending(null);
    }
  }

  return { messages, pending, error, send };
}
