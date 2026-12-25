"use client";

import { useCallback, useState } from "react";

/**
 * A message for an element with role="status". Each one is a new node, so screen readers announce it even when it
 * repeats the last one. `first` is there from the start.
 */
export function useStatus(first: string | null = null) {
  const [message, setMessage] = useState<{ text: string; n: number } | null>(first === null ? null : { text: first, n: 0 });
  const say = useCallback((text: string | null) => setMessage((m) => (text === null ? null : { text, n: (m?.n ?? 0) + 1 })), []);
  return { status: message && <span key={message.n}>{message.text}</span>, say };
}
