// Guide storage. Uses Supabase (Postgres via its REST API) when configured,
// otherwise a local JSON folder — fine for `npm run dev`, not for serverless hosting.

import { createHash } from "node:crypto";
import { promises as fs } from "fs";
import { cacheTag, revalidateTag } from "next/cache";
import path from "path";
import type { Guide } from "./types";

const LOCAL_DIR = path.join(process.cwd(), ".data", "guides");
const ID_RE = /^[a-z0-9]{6,32}$/;
const TOKEN_RE = /^[a-z0-9]{24}$/;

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
    if (problem) throw new Error(problem);
  }
  return sb;
}

const SETUP_HINT = "Run the latest supabase.sql in the Supabase SQL Editor (it is safe to run again).";

/** Turn common Supabase misconfigurations into messages that say how to fix them. */
async function supabaseError(res: Response): Promise<Error> {
  const body = await res.text();
  if (body.includes('"42501"')) {
    return new Error(
      `Supabase: permission denied on table 'guides'. ${SETUP_HINT} Also check that SUPABASE_SECRET_KEY is the secret key, not the publishable one.`,
    );
  }
  if (body.includes("PGRST205") || body.includes('"42P01"')) {
    return new Error(`Supabase: table 'guides' not found. ${SETUP_HINT}`);
  }
  if (body.includes("StepCast storage is full")) {
    return new Error("Storage is full, so new guides can't be published right now. (Site owner: delete old guides in Supabase, then run 'vacuum full public.guides;' in the SQL Editor to free the space.)");
  }
  if (res.status === 401) {
    return new Error("Supabase rejected the key. Check SUPABASE_SECRET_KEY (use the secret / service_role key, not the publishable / anon key).");
  }
  return new Error(`Supabase ${res.status}: ${body.slice(0, 300)}`);
}

/** The delete_hash column comes from a later version of supabase.sql; older setups may lack it. */
const missingDeleteColumn = (body: string) => body.includes("delete_hash");

/**
 * Store a guide. Returns its id and a secret delete token (null when the database hasn't been
 * upgraded with the delete_hash column yet — publishing still works, deleting doesn't).
 */
export async function saveGuide(guide: Guide): Promise<{ id: string; deleteToken: string | null }> {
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
    let res = await insert({ id, data: guide, delete_hash: hashToken(deleteToken) });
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
  if (storageMode() === "none") throw new Error("Publishing needs SUPABASE_URL and SUPABASE_SECRET_KEY.");
  await fs.mkdir(LOCAL_DIR, { recursive: true });
  await fs.writeFile(path.join(LOCAL_DIR, `${id}.json`), JSON.stringify(guide));
  await fs.writeFile(path.join(LOCAL_DIR, `${id}.key`), hashToken(deleteToken));
  return { id, deleteToken };
}

/**
 * Delete a guide if `token` is its delete token. Returns false when the guide doesn't exist or the
 * token is wrong (deliberately indistinguishable). The server-side cached copy is expired at once;
 * CDN copies of its screenshots and preview card expire on their own within 5 minutes (s-maxage=300).
 */
export async function deleteGuide(id: string, token: string): Promise<boolean> {
  if (!ID_RE.test(id) || !TOKEN_RE.test(token)) return false;
  const hash = hashToken(token);
  const sb = checkedConfig();
  let deleted = false;
  if (sb) {
    const res = await fetch(`${sb.url}/rest/v1/guides?id=eq.${id}&delete_hash=eq.${hash}&select=id`, {
      method: "DELETE",
      headers: { ...sbHeaders(sb.key), Prefer: "return=representation" },
    });
    if (!res.ok) {
      const body = await res.clone().text();
      if (body.includes('"42501"') || missingDeleteColumn(body)) {
        throw new Error(`Deleting isn't enabled on this database yet. ${SETUP_HINT}`);
      }
      throw await supabaseError(res);
    }
    deleted = ((await res.json()) as unknown[]).length > 0;
  } else {
    try {
      const stored = await fs.readFile(path.join(LOCAL_DIR, `${id}.key`), "utf8");
      if (stored.trim() === hash) {
        await fs.rm(path.join(LOCAL_DIR, `${id}.json`), { force: true });
        await fs.rm(path.join(LOCAL_DIR, `${id}.key`), { force: true });
        deleted = true;
      }
    } catch {
      deleted = false;
    }
  }
  // Drop the cached copy now: the next view must see that the guide is gone.
  if (deleted) revalidateTag(guideTag(id), { expire: 0 });
  return deleted;
}

/**
 * Load a published guide. Published guides never change, so the result is cached
 * ("use cache"): the share page's metadata, body, images and preview card share one read,
 * and Next.js's Cache Components rules (no uncached fetch in generateMetadata) are satisfied.
 * Returns null only when the guide doesn't exist. Storage failures throw, so a
 * temporary Supabase outage is never cached as "not found".
 */
export async function getGuide(id: string): Promise<Guide | null> {
  "use cache";
  cacheTag(guideTag(id));
  if (!ID_RE.test(id)) return null;
  const sb = checkedConfig();
  if (sb) {
    const res = await fetch(`${sb.url}/rest/v1/guides?id=eq.${id}&select=data`, {
      headers: sbHeaders(sb.key),
    });
    if (!res.ok) throw await supabaseError(res);
    const rows = (await res.json()) as { data: Guide }[];
    return rows[0]?.data ?? null;
  }
  try {
    return JSON.parse(await fs.readFile(path.join(LOCAL_DIR, `${id}.json`), "utf8"));
  } catch {
    return null;
  }
}

/**
 * Tiny uncached query used by the daily keep-alive cron: free Supabase projects pause after
 * about a week without activity, which would break every share link.
 */
export async function pingStorage(): Promise<{ storage: ReturnType<typeof storageMode>; ok: boolean; status?: number }> {
  const mode = storageMode();
  const sb = supabaseConfig();
  if (!sb) return { storage: mode, ok: mode !== "none" };
  const res = await fetch(`${sb.url}/rest/v1/guides?select=id&limit=1`, { headers: sbHeaders(sb.key) });
  return { storage: mode, ok: res.ok, status: res.status };
}
