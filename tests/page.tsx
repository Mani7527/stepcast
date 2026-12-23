// For tests of whole components: a page with them on it, and hands to use it with. The server is a function of the test.

import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";
import { I18nProvider } from "@/components/I18n";
import en from "@/lib/i18n/en";

export const ui = en.ui;
export const KEY = "abcdefghijkmnpqrstuvwxyz";
export const ID = "abc123def0";

export interface Call {
  method: string;
  path: string;
  key: string | null;
  version: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- whatever was sent
  body: any;
}
export const calls: Call[] = [];
export const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
/** Answers every request from now on. `calls` has them all. */
export const server = (reply: (call: Call) => Response | Promise<Response>) =>
  vi.stubGlobal("fetch", async (path: string, { method = "GET", headers = {}, body }: RequestInit = {}) => {
    const h = new Headers(headers);
    const call = { method, path, key: h.get("x-guide-token"), version: h.get("x-guide-version"), body: body && JSON.parse(body as string) };
    calls.push(call);
    return reply(call);
  });
/** An answer that comes when the test says so. */
export function later() {
  let give!: (r: Response) => void;
  let fail!: (e: Error) => void;
  const reply = new Promise<Response>((resolve, reject) => {
    give = resolve;
    fail = reject;
  });
  return { reply, give, lose: () => fail(new TypeError("Failed to fetch")) };
}

let roots: Root[] = [];
/** Puts something on the page. Call the result with something else to change it. */
export function show(children: React.ReactNode) {
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  roots.push(root);
  const render = (now: React.ReactNode) =>
    root.render(
      <I18nProvider lang="en" texts={ui}>
        {now}
      </I18nProvider>,
    );
  render(children);
  return render;
}
export function close() {
  for (const root of roots) root.unmount();
  roots = [];
  document.body.innerHTML = "";
}

/** Waits until `look` finds something. */
export const until = <T,>(look: () => T | Promise<T>) =>
  vi.waitFor(async () => {
    const found = await look();
    if (!found) throw new Error(`Not there: ${look}\n${document.body.textContent}`);
    return found as NonNullable<T>;
  });
export const pause = (ms = 30) => new Promise((r) => setTimeout(r, ms));

const visible = (e: HTMLElement) => {
  for (let at: HTMLElement | null = e; at; at = at.parentElement) if (at.style.display === "none") return false;
  return true;
};
const buttons = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("button, a")].filter(
    (b) => visible(b) && (b.textContent!.trim() === name || b.getAttribute("aria-label") === name),
  );
export const button = (name: string, nth = 0): HTMLElement | undefined => buttons(name)[nth];
const on = (b: HTMLElement | undefined) =>
  b && !(b as HTMLButtonElement).disabled && b.getAttribute("aria-disabled") !== "true" ? b : undefined;
/** Clicks a button, once it can be used. */
export const press = async (name: string, nth = 0) => (await until(() => on(button(name, nth)))).click();
export const says = (text: string) => until(() => document.body.textContent!.includes(text));

export const fields = () => [...document.querySelectorAll("textarea")].filter(visible);
/** Types into a field the way a person does, as far as React can tell. */
export function type(field: HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = field instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLTextAreaElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(field, value);
  field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}
