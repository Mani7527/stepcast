// @vitest-environment happy-dom
// The page "My guides" as a whole, signed out and signed in.

import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Library from "@/components/Library";
import { newWriter, removeDraft, saveDraft } from "@/lib/drafts";
import { parsePublished, publishedSnapshot, rememberPublished, wasDeleted } from "@/lib/history";
import { count, fill } from "@/lib/i18n/format";
import { KEYS_AT_ONCE } from "@/lib/limits";
import { answer, button, type Call, calls, close, KEY, pause, press, says, server, show, ui, until } from "./page";

vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
const me = vi.hoisted(() => ({ account: { user: null as { name: string; picture: null } | null, providers: [] } }));
vi.mock("@/lib/account", () => ({ useAccount: () => me.account }));

const signIn = () => (me.account = { user: { name: "A", picture: null }, providers: [] });
const id = (n: number) => `guide${n}xyz`;
/** The guides this browser knows, `id(0)` last. */
const knows = (n: number) => {
  for (let i = 0; i < n; i++) rememberPublished({ id: id(i), title: `Guide **${i}**`, url: `/g/${id(i)}`, at: "2026-12-01", deleteToken: KEY });
};
const known = () => parsePublished(publishedSnapshot()).map((e) => e.id);
/** Which of them are gone for everyone. The Studio can still have one of those open. */
const gone = () => [0, 1, 2, 7].filter((n) => wasDeleted(id(n)));
const inAccount = (...ids: string[]) => ids.map((id) => ({ id, title: `Mine ${id}`, createdAt: "2026-12-01", updatedAt: null, views: 1, helpful: 0, unhelpful: 0 }));
const numbers = { views: 3, helpful: 1, unhelpful: 1 };
const statsFor = (c: Call, gone: string[] = []) =>
  answer({ stats: Object.fromEntries(c.body.guides.filter((g: { id: string }) => !gone.includes(g.id)).map((g: { id: string }) => [g.id, numbers])) });

beforeEach(() => {
  me.account = { user: null, providers: [] };
  localStorage.clear();
  vi.stubGlobal("confirm", () => true);
});
afterEach(async () => {
  close();
  calls.length = 0;
  await pause();
  vi.unstubAllGlobals();
});

describe("signed out", () => {
  it("lists what this browser published, with its numbers, and deletes with the guide's key", async () => {
    knows(3);
    server((c) => (c.path === "/api/stats" ? statsFor(c) : answer({ ok: true })));
    show(<Library />);
    await says("50%");
    expect([...document.querySelectorAll("li a.font-bold")].map((a) => a.textContent)).toEqual(["Guide 2", "Guide 1", "Guide 0"]);
    await press(fill(ui.common.deleteNamed, { title: "Guide 1" }));
    await says(fill(ui.published.deleted, { title: "Guide 1" }));
    expect(calls.find((c) => c.method === "DELETE")).toMatchObject({ path: `/api/guides/${id(1)}`, body: { token: KEY } });
    expect(known()).toEqual([id(2), id(0)]);
    expect(gone()).toEqual([1]);
    // The keyboard goes on from the row that came in its place.
    expect(document.activeElement?.closest("li")?.textContent).toContain("Guide 0");
  });

  it("still says what happened when the last one is gone", async () => {
    knows(1);
    server((c) => (c.path === "/api/stats" ? statsFor(c) : answer({ ok: true })));
    show(<Library />);
    await press(fill(ui.published.removeNamed, { title: "Guide 0" }));
    await says(fill(ui.published.removed, { title: "Guide 0" }));
    expect(document.activeElement?.textContent).toBe(ui.published.title);
    expect(gone()).toEqual([]); // its link still works
  });

  it("shows the private link when the browser doesn't let us copy it", async () => {
    knows(1);
    server((c) => statsFor(c));
    const copy = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("NotAllowedError"));
    show(<Library />);
    await press(fill(ui.published.copyEditNamed, { title: "Guide 0" }));
    await says(`${ui.common.editLinkNotCopied} http://localhost:3000/studio?edit=${id(0)}#key=${KEY}`);
    copy.mockRestore();
  });

  it("invites to make a first guide when there is none", async () => {
    show(<Library />);
    await says(ui.library.emptyTitle);
    await pause();
    expect(button(ui.studio.continue)).toBeUndefined();
  });

  it("leads to work that isn't published yet, as long as there is some", async () => {
    const guide = { title: "T", summary: "", transcript: "", createdAt: "2026-12-01", steps: [] };
    const me = newWriter(null);
    await saveDraft("new:2026-12-01", { guide, frames: [], flags: [], editing: null, sending: null }, me);
    show(<Library />);
    const link = await until(() => button(ui.studio.continue));
    expect(link.getAttribute("href")).toBe("/studio");
    await removeDraft("new:2026-12-01", me);
    await until(() => !button(ui.studio.continue));
  });
});

describe("signed in", () => {
  beforeEach(signIn);

  it("adds all guides of this browser to the account, however many there are", async () => {
    const many = KEYS_AT_ONCE + 3;
    knows(many);
    let mine: string[] = [];
    server((c) => {
      if (c.path === "/api/stats") return statsFor(c);
      if (c.method === "GET") return answer({ guides: inAccount(...mine) });
      const ids = c.body.guides.map((g: { id: string }) => g.id);
      mine = [...mine, ...ids];
      return answer({ claimed: ids });
    });
    show(<Library />);
    await says(count("en", ui.library.toAdd, many));
    await press(ui.library.add);
    await says(count("en", ui.library.added, many));
    expect(calls.filter((c) => c.method === "POST" && c.path === "/api/library").map((c) => c.body.guides.length)).toEqual([KEYS_AT_ONCE, 3]);
    expect(button(ui.library.add)).toBeUndefined();
    expect(document.activeElement?.textContent).toBe(ui.common.myGuides);
  });

  it("lists a guide that is in another account next to them, and forgets one that is gone", async () => {
    knows(2);
    server((c) => {
      if (c.path === "/api/stats") return statsFor(c, [id(0)]);
      return c.method === "GET" ? answer({ guides: [] }) : answer({ claimed: [] });
    });
    show(<Library />);
    await press(ui.library.add);
    await says(ui.library.nothingToAdd);
    expect(known()).toEqual([id(1)]);
    expect(gone()).toEqual([0]);
    // It can still be changed from here, but isn't offered again.
    await until(() => button(fill(ui.common.editNamed, { title: "Guide 1" })));
    expect(button(ui.library.add)).toBeUndefined();
    expect(document.body.textContent).not.toContain(ui.library.emptyTitle);
  });

  it("deletes from the account without a key, and from this browser's list with it", async () => {
    knows(1);
    server((c) => (c.method === "GET" ? answer({ guides: inAccount(id(0), id(7)) }) : answer({ ok: true })));
    show(<Library />);
    await press(fill(ui.common.deleteNamed, { title: `Mine ${id(0)}` }));
    await says(fill(ui.library.deleted, { title: `Mine ${id(0)}` }));
    expect(calls.at(-1)).toMatchObject({ method: "DELETE", path: `/api/guides/${id(0)}`, body: {} });
    expect(known()).toEqual([]);
    expect(gone()).toEqual([0]);
    expect(document.activeElement?.closest("li")?.textContent).toContain(id(7));
  });
});
