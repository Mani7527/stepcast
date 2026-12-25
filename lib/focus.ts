"use client";

/** After something was removed from a list, the keyboard goes on from what took its place, or else from `heading`. */
export function focusNext(list: Element | null, i: number, heading: HTMLElement | null) {
  const left = list?.children;
  const next = left?.[Math.min(i, left.length - 1)]?.querySelector<HTMLElement>("a, button");
  (next ?? heading)?.focus();
}
