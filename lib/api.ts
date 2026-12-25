"use client";
// Calls to our own API. Every failure is an AppError, so it can be shown in the interface's language.

import { AppError } from "./errors";
import type { Guide, Work } from "./types";

/** Like fetch, but throws when the answer isn't a good one. */
export async function call(path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new AppError("offline", { detail: (e as Error).message });
  }
  if (res.ok) return res;
  // Not every failure comes from our own code: the host answers with a page of its own when it times out.
  const json = await res.json().catch(() => null);
  throw typeof json?.code === "string"
    ? new AppError(json.code, { n: json.n, version: json.version, status: res.status, detail: json.error })
    : new AppError("server", { n: res.status, status: res.status });
}

/** Send JSON. */
export const send = (method: "POST" | "PUT" | "DELETE", path: string, body: unknown, init?: RequestInit) =>
  call(path, { ...init, method, headers: { "Content-Type": "application/json", ...init?.headers }, body: JSON.stringify(body) });

/** A published guide, for the editor. The screenshots to choose from are its own. */
export async function fetchWork(id: string): Promise<Work> {
  const guide = (await (await call(`/api/guides/${id}`)).json()) as Guide;
  return { guide, frames: guide.steps.flatMap((s) => (s.image ? [{ dataUrl: s.image }] : [])), flags: [] };
}

/** Whether a key opens a guide: only then does the server say how the guide is doing. */
export async function keyWorks(id: string, token: string): Promise<boolean> {
  try {
    const { stats } = await (await send("POST", "/api/stats", { guides: [{ id, token }] })).json();
    return Object.hasOwn(stats, id);
  } catch {
    return false;
  }
}
