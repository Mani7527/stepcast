"use client";

import { useCallback, useState } from "react";

/**
 * A message for an element with role="status". Each one is a new node, so screen readers announce it even when it
 * repeats the last one.
 */
export function useStatus() {
  const [message, setMessage] = useState<{ text: string; n: number } | null>(null);
  const say = useCallback((text: string | null) => setMessage((m) => (text === null ? null : { text, n: (m?.n ?? 0) + 1 })), []);
  return { status: message && <span key={message.n}>{message.text}</span>, say };
}
