// Guide storage. Uses Supabase (Postgres via its REST API) when configured,
// otherwise a local JSON folder — fine for `npm run dev`, not for serverless hosting.

import { createHash, createHmac } from "node:crypto";
import { promises as fs } from "fs";
import { cacheTag, revalidateTag } from "next/cache";
import path from "path";
import { cache } from "react";
import { AppError } from "./errors";
import type { Guide, GuideListItem, GuideStats } from "./types";

const LOCAL_DIR = path.join(process.cwd(), ".data", "guides");
const ID_RE = /^[a-z0-9]{6,32}$/;
const TOKEN_RE = /^[a-z0-9]{24}$/;
/** Account ids are "<provider>:<their numeric or short id>". */
const OWNER_RE = /^[a-z]{2,12}:[A-Za-z0-9_-]{1,64}$/;

/** Read config on every call (not at import time) so env changes are always picked up. */
function supabaseConfig(): { url: string; key: string } | null {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  // Either the new "secret" key (sb_secret_…) or the legacy service_role JWT.
  const key = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (!rawUrl || !key) return null;
  return { url: normalizeSupabaseUrl(rawUrl), key };
}

/**
 * Supabase shows the project URL both as https://<ref>.supabase.co and as
 * https://<ref>.supabase.co/rest/v1/ — accept either (and stray whitespace).
 */
export function normalizeSupabaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
}

/** Catch the common mistake of pasting the public (publishable / anon) key instead of the secret one. */
export function keyProblem(key: string): string | null {
  if (key.startsWith("sb_publishable_")) {
    return "SUPABASE_SECRET_KEY contains the publishable key. Copy the secret key (sb_secret_…) from Supabase → Project Settings → API Keys.";
  }
  if (key.startsWith("eyJ")) {
    try {
      const role = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8")).role;
      if (role !== "service_role") {
        return `SUPABASE_SECRET_KEY is the "${role}" key. Use the service_role key (or a new sb_secret_… key) instead.`;
      }
    } catch {
      return "SUPABASE_SECRET_KEY doesn't look like a valid Supabase key.";
    }
  }
  return null;
}

/** Random lowercase id from a 32-letter alphabet (b % 32 stays uniform). */
function randomString(length: number) {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => abc[b % abc.length]).join("");
}
export const newId = () => randomString(10);
/** 24 chars x 5 bits = 120 bits: unguessable. Only its hash is stored. */
const newDeleteToken = () => randomString(24);
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const guideTag = (id: string) => `guide:${id}`;

export function storageMode(): "supabase" | "local" | "none" {
  if (supabaseConfig()) return "supabase";
  return process.env.VERCEL ? "none" : "local";
}

function sbHeaders(key: string): Record<string, string> {
  const h: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  // Legacy keys are JWTs and also go in Authorization; new sb_secret_ keys only need apikey.
  if (key.startsWith("eyJ")) h.Authorization = `Bearer ${key}`;
  return h;
}

function checkedConfig() {
  const sb = supabaseConfig();
  if (sb) {
    const problem = keyProblem(sb.key);
    if (problem) throw setup(problem);
  }
  return sb;
}

const SETUP_HINT = "Run the latest supabase.sql in the Supabase SQL Editor (it is safe to run again).";

/** Something only the site's owner can fix. Visitors are told that much; how to fix it goes to the log and the API's answer. */
const setup = (detail: string) => new AppError("storageSetup", { detail });

/** Turn common Supabase misconfigurations into messages that say how to fix them. */
async function supabaseError(res: Response): Promise<AppError> {
  const body = await res.text();
  if (body.includes('"42501"')) {
    return setup(
      `Supabase: permission denied on table 'guides'. ${SETUP_HINT} Also check that SUPABASE_SECRET_KEY is the secret key, not the publishable one.`,
    );
  }
  if (body.includes("PGRST205") || body.includes('"42P01"')) {
    return setup(`Supabase: table 'guides' not found. ${SETUP_HINT}`);
  }
  if (body.includes("StepCast storage is full")) {
    return new AppError("storageFull", {
      detail: "Storage is full. Delete old guides in Supabase, then run 'vacuum full public.guides;' in the SQL Editor to free the space.",
    });
  }
  if (res.status === 401) {
    return setup("Supabase rejected the key. Check SUPABASE_SECRET_KEY (use the secret / service_role key, not the publishable / anon key).");
  }
  if (missingColumn(body)) return setup(`This database needs an update. ${SETUP_HINT}`);
  return new AppError("server", { n: res.status, detail: `Supabase ${res.status}: ${body.slice(0, 300)}` });
}

/** The delete_hash column comes from a later version of supabase.sql; older setups may lack it. */
const missingDeleteColumn = (body: string) => body.includes("delete_hash");
/** 42703 = undefined column in a filter or select; PGRST204 = unknown column in a body. */
const missingColumn = (body: string) => body.includes('"42703"') || body.includes('"PGRST204"') || missingDeleteColumn(body);

/**
 * Store a guide. Returns its id and a secret delete token (null when the database hasn't been
 * upgraded with the delete_hash column yet — publishing still works, deleting doesn't).
 */
export async function saveGuide(guide: Guide, owner: string | null = null): Promise<{ id: string; deleteToken: string | null }> {
  const id = newId();
  const deleteToken = newDeleteToken();
  const sb = checkedConfig();
  if (sb) {
    const insert = (row: object) =>
      fetch(`${sb.url}/rest/v1/guides`, {
        method: "POST",
        headers: { ...sbHeaders(sb.key), Prefer: "return=minimal" },
        body: JSON.stringify(row),
      });
    // owner_id is only sent when signed in, so publishing keeps working on a database without that column.
    let res = await insert({ id, data: guide, delete_hash: hashToken(deleteToken), ...(owner ? { owner_id: owner } : {}) });
    if (!res.ok) {
      const body = await res.clone().text();
      if (res.status === 400 && missingDeleteColumn(body)) {
        console.warn("guides.delete_hash is missing: publishing without a delete token.", SETUP_HINT);
        res = await insert({ id, data: guide });
        if (!res.ok) throw await supabaseError(res);
        return { id, deleteToken: null };
      }
      throw await supabaseError(res);
    }
    return { id, deleteToken };
  }
  if (storageMode() === "none") throw setup("Publishing needs SUPABASE_URL and SUPABASE_SECRET_KEY.");
  await fs.mkdir(LOCAL_DIR, { recursive: true });
  await fs.writeFile(path.join(LOCAL_DIR, `${id}.json`), JSON.stringify(guide));
  await fs.writeFile(path.join(LOCAL_DIR, `${id}.key`), hashToken(deleteToken));
  await writeMeta(id, { owner, createdAt: new Date().toISOString(), updatedAt: null, views: 0, helpful: 0, unhelpful: 0 });
  return { id, deleteToken };
}

// ── Local development only: what Supabase keeps in columns next to the guide. ──

interface Meta {
  owner: string | null;
  createdAt: string;
  updatedAt: string | null;
  views: number;
  helpful: number;
  unhelpful: number;
}
const metaFile = (id: string) => path.join(LOCAL_DIR, `${id}.meta.json`);
const writeMeta = (id: string, m: Meta) => fs.writeFile(metaFile(id), JSON.stringify(m));
async function readMeta(id: string): Promise<Meta> {
  try {
    return JSON.parse(await fs.readFile(metaFile(id), "utf8"));
  } catch {
    return { owner: null, createdAt: "", updatedAt: null, views: 0, helpful: 0, unhelpful: 0 };
  }
}

/** Proof that a caller may change a guide: the token from publishing it, or the account that owns it. */
export interface Access {
  token?: string;
  owner?: string | null;
}

/**
 * PostgREST filter matching the guide only for someone allowed to change it, or null for no usable proof.
 * Everything put into the URL is either checked against a strict pattern or encoded.
 */
function accessFilter(id: string, { token, owner }: Access): string | null {
  if (!ID_RE.test(id)) return null;
  const by: string[] = [];
  if (token && TOKEN_RE.test(token)) by.push(`delete_hash.eq.${hashToken(token)}`);
  if (owner && OWNER_RE.test(owner)) by.push(`owner_id.eq."${owner}"`);
  if (by.length === 0) return null;
  // A single proof uses a plain filter, so token-only calls don't need the owner_id column.
  if (by.length === 1) return `id=eq.${id}&${encodeURI(by[0].replace(".eq.", "=eq.").replaceAll('"', ""))}`;
  return `id=eq.${id}&or=(${encodeURIComponent(by.join(","))})`;
}

async function localAccess(id: string, { token, owner }: Access): Promise<boolean> {
  if (!ID_RE.test(id)) return false;
  if (owner && (await readMeta(id)).owner === owner) return true;
  if (!token || !TOKEN_RE.test(token)) return false;
  try {
    return (await fs.readFile(path.join(LOCAL_DIR, `${id}.key`), "utf8")).trim() === hashToken(token);
  } catch {
    return false;
  }
}

/** Change rows matched by `filter`; returns how many. */
async function patchRows(sb: { url: string; key: string }, filter: string, row: object): Promise<number> {
  const res = await fetch(`${sb.url}/rest/v1/guides?${filter}&select=id`, {
    method: "PATCH",
    headers: { ...sbHeaders(sb.key), Prefer: "return=representation" },
    body: JSON.stringify(row),
  });
  if (!res.ok) {
    const body = await res.clone().text();
    if (body.includes('"42501"') || missingColumn(body)) throw setup(`Updating isn't enabled on this database yet. ${SETUP_HINT}`);
    throw await supabaseError(res);
  }
  return ((await res.json()) as unknown[]).length;
}

/** "changed": the public guide is no longer the version these changes were made to. */
export type UpdateResult = "done" | "denied" | "changed";

/** When a guide was published and last updated. Null when it doesn't exist. */
async function version(id: string): Promise<{ createdAt: string; updatedAt: string | null } | null> {
  if (!ID_RE.test(id)) return null;
  const sb = checkedConfig();
  if (!sb) {
    const guide = await loadGuide(id);
    return guide && { createdAt: guide.createdAt, updatedAt: guide.updatedAt ?? null };
  }
  const columns = encodeURIComponent("createdAt:data->>createdAt,updatedAt:data->>updatedAt");
  const res = await fetch(`${sb.url}/rest/v1/guides?id=eq.${id}&select=${columns}`, { headers: sbHeaders(sb.key), cache: "no-store" });
  if (!res.ok) throw await supabaseError(res);
  return (await res.json())[0] ?? null;
}

/**
 * Replace a published guide's content, keeping its link and its first date. `base` is the `updatedAt` of the version
 * the changes were made to (null: never updated); without it, whatever is public now is replaced.
 */
export async function updateGuide(id: string, access: Access, guide: Guide, base?: string | null): Promise<UpdateResult> {
  const sb = checkedConfig();
  const filter = sb && accessFilter(id, access);
  if (sb ? !filter : !(await localAccess(id, access))) return "denied";
  const before = await version(id);
  if (!before) return "denied"; // there is no such guide
  if (base !== undefined && base !== before.updatedAt) return "changed";
  const data = { ...guide, createdAt: before.createdAt };
  if (sb) {
    // The database checks it once more while it makes the change: two people can press the button at the same moment.
    const is = base === null ? "is.null" : `eq.${encodeURIComponent(base ?? "")}`;
    const same = base === undefined ? "" : `&${encodeURIComponent("data->>updatedAt")}=${is}`;
    if ((await patchRows(sb, filter + same, { data, updated_at: guide.updatedAt })) === 0) {
      const now = same ? await version(id) : before;
      return now && now.updatedAt !== before.updatedAt ? "changed" : "denied";
    }
  } else {
    await fs.writeFile(path.join(LOCAL_DIR, `${id}.json`), JSON.stringify(data));
    await writeMeta(id, { ...(await readMeta(id)), updatedAt: guide.updatedAt ?? null });
  }
  revalidateTag(guideTag(id), { expire: 0 });
  return "done";
}

/** Move a guide published without an account into one. Only the token proves it's yours, and it can't be taken twice. */
export async function claimGuide(id: string, token: string, owner: string): Promise<boolean> {
  if (!OWNER_RE.test(owner)) return false;
  const sb = checkedConfig();
  if (sb) {
    const filter = accessFilter(id, { token });
    return filter !== null && (await patchRows(sb, `${filter}&owner_id=is.null`, { owner_id: owner })) > 0;
  }
  if (!(await localAccess(id, { token }))) return false;
  const meta = await readMeta(id);
  if (meta.owner) return false;
  await writeMeta(id, { ...meta, owner });
  return true;
}

const LIST_COLUMNS = "id,title:data->>title,createdAt:created_at,updatedAt:updated_at,views,helpful,unhelpful";

/** An account's guides, newest first, without their (large) contents. */
export async function listGuides(owner: string): Promise<GuideListItem[]> {
  if (!OWNER_RE.test(owner)) return [];
  const sb = checkedConfig();
  if (sb) {
    const res = await fetch(
      `${sb.url}/rest/v1/guides?owner_id=eq.${encodeURIComponent(owner)}&select=${encodeURIComponent(LIST_COLUMNS)}&order=created_at.desc&limit=200`,
      { headers: sbHeaders(sb.key), cache: "no-store" },
    );
    if (!res.ok) {
      if (missingColumn(await res.clone().text())) throw setup(`Accounts aren't enabled on this database yet. ${SETUP_HINT}`);
      throw await supabaseError(res);
    }
    return res.json();
  }
  const files = await fs.readdir(LOCAL_DIR).catch(() => [] as string[]);
  const items: GuideListItem[] = [];
  for (const f of files.filter((n) => n.endsWith(".meta.json"))) {
    const id = f.replace(".meta.json", "");
    const m = await readMeta(id);
    if (m.owner !== owner) continue;
    const title = JSON.parse(await fs.readFile(path.join(LOCAL_DIR, `${id}.json`), "utf8")).title;
    items.push({ id, title, createdAt: m.createdAt, updatedAt: m.updatedAt, views: m.views, helpful: m.helpful, unhelpful: m.unhelpful });
  }
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** How guides are doing, for whoever holds their keys. Guides that are gone, or whose key is wrong, are left out. */
export async function guideStats(guides: { id: string; token: string }[]): Promise<Record<string, GuideStats>> {
  const asked = guides.filter((g) => ID_RE.test(g.id) && TOKEN_RE.test(g.token));
  if (asked.length === 0) return {};
  const sb = checkedConfig();
  if (!sb) {
    const out: Record<string, GuideStats> = {};
    for (const { id, token } of asked) {
      if (!(await localAccess(id, { token }))) continue;
      const { views, helpful, unhelpful } = await readMeta(id);
      out[id] = { views, helpful, unhelpful };
    }
    return out;
  }
  const res = await fetch(
    `${sb.url}/rest/v1/guides?id=in.(${asked.map((g) => g.id).join(",")})&select=id,views,helpful,unhelpful,delete_hash`,
    { headers: sbHeaders(sb.key), cache: "no-store" },
  );
  if (!res.ok) throw await supabaseError(res);
  const rows = (await res.json()) as (GuideStats & { id: string; delete_hash: string | null })[];
  const hashes = new Map(asked.map((g) => [g.id, hashToken(g.token)]));
  return Object.fromEntries(
    rows.filter((r) => r.delete_hash === hashes.get(r.id)).map(({ id, views, helpful, unhelpful }) => [id, { views, helpful, unhelpful }]),
  );
}

export const GUIDE_EVENTS = ["view", "helpful", "unhelpful"] as const;
export type GuideEvent = (typeof GUIDE_EVENTS)[number];

/** Count one event. Unknown guides are ignored. */
export async function countEvent(id: string, event: GuideEvent): Promise<void> {
  if (!ID_RE.test(id)) return;
  const sb = checkedConfig();
  if (sb) {
    const res = await fetch(`${sb.url}/rest/v1/rpc/count_guide_event`, {
      method: "POST",
      headers: sbHeaders(sb.key),
      body: JSON.stringify({ p_id: id, p_event: event }),
    });
    if (!res.ok) throw await supabaseError(res);
    return;
  }
  const exists = await fs.access(path.join(LOCAL_DIR, `${id}.json`)).then(() => true, () => false);
  if (!exists) return;
  const m = await readMeta(id);
  const field = event === "view" ? "views" : event;
  await writeMeta(id, { ...m, [field]: m[field] + 1 });
}

/**
 * Count a call against a limit shared by all server instances. Seconds to wait, 0 if allowed, null if unavailable.
 * The key names a caller by network address, so it is stored as a hash made with our secret key: a plain one could be
 * turned back into the address by trying them all.
 */
export async function sharedRateHit(key: string, limit: number, windowS: number): Promise<number | null> {
  const sb = supabaseConfig();
  if (!sb) return null;
  try {
    const res = await fetch(`${sb.url}/rest/v1/rpc/hit_rate_limit`, {
      method: "POST",
      headers: sbHeaders(sb.key),
      body: JSON.stringify({ p_key: createHmac("sha256", sb.key).update(key).digest("hex"), p_limit: limit, p_window: windowS }),
      signal: AbortSignal.timeout(1500),
    });
    const wait = res.ok ? await res.json() : null;
    return typeof wait === "number" ? wait : null;
  } catch {
    return null;
  }
}

/**
 * Delete a guide, given its delete token or the account that owns it. Returns false when the guide doesn't
 * exist or access is denied (deliberately indistinguishable). The server-side cached copy is expired at once;
 * CDN copies of its screenshots and preview card expire on their own within 5 minutes (s-maxage=300).
 */
export async function deleteGuide(id: string, access: Access): Promise<boolean> {
  const sb = checkedConfig();
  let deleted = false;
  if (sb) {
    const filter = accessFilter(id, access);
    if (!filter) return false;
    const res = await fetch(`${sb.url}/rest/v1/guides?${filter}&select=id`, {
      method: "DELETE",
      headers: { ...sbHeaders(sb.key), Prefer: "return=representation" },
    });
    if (!res.ok) {
      const body = await res.clone().text();
      if (body.includes('"42501"') || missingColumn(body)) {
        throw setup(`Deleting isn't enabled on this database yet. ${SETUP_HINT}`);
      }
      throw await supabaseError(res);
    }
    deleted = ((await res.json()) as unknown[]).length > 0;
  } else if (await localAccess(id, access)) {
    for (const ext of ["json", "key", "meta.json"]) await fs.rm(path.join(LOCAL_DIR, `${id}.${ext}`), { force: true });
    deleted = true;
  }
  // Drop the cached copy now: the next view must see that the guide is gone.
  if (deleted) revalidateTag(guideTag(id), { expire: 0 });
  return deleted;
}

/** Read a guide from storage. Null only when it doesn't exist: failures throw, so an outage never looks like "not found". */
export async function loadGuide(id: string): Promise<Guide | null> {
  if (!ID_RE.test(id)) return null;
  const sb = checkedConfig();
  if (sb) {
    const res = await fetch(`${sb.url}/rest/v1/guides?id=eq.${id}&select=data`, { headers: sbHeaders(sb.key) });
    if (!res.ok) throw await supabaseError(res);
    const rows = (await res.json()) as { data: Guide }[];
    return rows[0] ? published(rows[0].data) : null;
  }
  try {
    return published(JSON.parse(await fs.readFile(path.join(LOCAL_DIR, `${id}.json`), "utf8")));
  } catch {
    return null;
  }
}

/** The first version of StepCast stored the narration too. It was never meant to be public. */
const published = (guide: Guide): Guide => ({ ...guide, transcript: "" });

async function cachedGuide(id: string): Promise<Guide | null> {
  "use cache";
  cacheTag(guideTag(id));
  return loadGuide(id);
}

/**
 * A published guide, for pages. Next.js's Cache Components rules want page data to be cached; between requests nothing
 * is kept (cacheMaxMemorySize in next.config.ts), because an edit or deletion on one server instance can't reach the
 * memory of the others. React's cache() makes a page's metadata and content share one read.
 */
export const getGuide = cache(cachedGuide);

/**
 * The screenshot of step `n`, without reading the rest of the guide, which can be 40 times bigger. With `step`, the id
 * of the step it is for: an edit can move steps while someone has the page open.
 */
export async function getScreenshot(id: string, n: number, step: string | null): Promise<string | null> {
  if (!ID_RE.test(id)) return null;
  const sb = checkedConfig();
  if (sb) {
    const columns = encodeURIComponent(`image:data->steps->${n}->>image,step:data->steps->${n}->>id`);
    const res = await fetch(`${sb.url}/rest/v1/guides?id=eq.${id}&select=${columns}`, { headers: sbHeaders(sb.key), cache: "no-store" });
    if (!res.ok) throw await supabaseError(res);
    const row = ((await res.json()) as { image: string | null; step: string | null }[])[0];
    if (!row || step === null || row.step === step) return row?.image ?? null;
  }
  const steps = (await loadGuide(id))?.steps ?? [];
  return (step === null ? steps[n] : steps.find((s) => s.id === step))?.image ?? null;
}

/**
 * Run once a day by the keep-alive cron. A tiny query keeps a free Supabase project awake: it pauses after about a week
 * without activity, which would break every share link. Rate-limit counts that have run out are deleted.
 */
export async function pingStorage(): Promise<{ storage: ReturnType<typeof storageMode>; ok: boolean; status?: number }> {
  const mode = storageMode();
  const sb = supabaseConfig();
  if (!sb) return { storage: mode, ok: mode !== "none" };
  const res = await fetch(`${sb.url}/rest/v1/guides?select=id&limit=1`, { headers: sbHeaders(sb.key) });
  const old = `reset_at=lt.${encodeURIComponent(new Date().toISOString())}`;
  const cleaned = await fetch(`${sb.url}/rest/v1/rate_limits?${old}`, { method: "DELETE", headers: sbHeaders(sb.key) }).catch(() => null);
  if (!cleaned?.ok) console.warn("Couldn't delete old rate-limit counts:", cleaned?.status ?? "no answer", SETUP_HINT);
  return { storage: mode, ok: res.ok, status: res.status };
}
