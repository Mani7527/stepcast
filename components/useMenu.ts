"use client";

import { useCallback, useEffect, useRef } from "react";

/** For a menu made of <details>: a tap next to it closes it, and so does Escape. `close` also gives the focus back to its button. */
export function useMenu() {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = useCallback(() => {
    if (!menu.current?.open) return;
    menu.current.open = false;
    menu.current.querySelector("summary")?.focus();
  }, []);
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false;
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [close]);
  return { menu, close };
}
