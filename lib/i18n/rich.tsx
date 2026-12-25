import { Fragment, type ReactNode } from "react";
import type { Vars } from "./format";

/** The names of the <tags> in a text. */
type Tags<S> = S extends `${string}</${infer N}>${infer Rest}` ? N | Tags<Rest> : never;

type Parts<S> = Record<Vars<S>, ReactNode> & Record<Tags<S>, (words: string) => ReactNode>;

/**
 * A text with elements in it: `<link>words</link>` goes through the function called "link", and `{title}` becomes the
 * element called "title". Values are never read as text, so a guide's title can't add tags of its own.
 */
export function rich<S extends string>(text: S, parts: Parts<S>): ReactNode {
  const byName = parts as Record<string, ReactNode | ((words: string) => ReactNode)>;
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(/\{(\w+)\}|<(\w+)>(.*?)<\/\2>/g)) {
    const part = byName[m[1] ?? m[2]];
    // Numbers can also stand inside a tag: "<b>{n} steps</b>".
    const element = typeof part === "function" ? part(m[3].replace(/\{(\w+)\}/g, (_, name) => String(byName[name]))) : part;
    out.push(text.slice(at, m.index), <Fragment key={m.index}>{element}</Fragment>);
    at = m.index + m[0].length;
  }
  return [...out, text.slice(at)];
}
