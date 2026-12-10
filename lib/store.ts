// Guide storage. Uses Supabase (Postgres via its REST API) when configured,
// otherwise a local JSON folder — fine for `npm run dev`, not for serverless hosting.

import { promises as fs } from "fs";
import path from "path";
import type { Guide } from "./types";

const LOCAL_DIR = path.join(process.cwd(), ".data", "guides");

/** Read config on every call (not at import time) so env changes are always picked up. */
function supabaseConfig(): { url: string; key: string } | null {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  // Either the new "secret" key (sb_secret_…) or the legacy service_role JWT.
  const key = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (!rawUrl || !key) return null;
  // Supabase shows the project URL both as https://<ref>.supabase.co and as
  // https://<ref>.supabase.co/rest/v1/ — accept either.
  const url = rawUrl.replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
  return { url, key };
}

/** Catch the common mistake of pasting the public (publishable / anon) key instead of the secret one. */
function keyProblem(key: string): string | null {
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

export function newId() {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789"; // 32 chars, so b % 32 stays uniform
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => abc[b % abc.length]).join("");
}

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

/** Turn common Supabase misconfigurations into messages that say how to fix them. */
async function supabaseError(res: Response): Promise<Error> {
  const body = await res.text();
  if (body.includes('"42501"')) {
    return new Error(
      "Supabase: permission denied on table 'guides'. Run supabase.sql (it includes the GRANT) in the Supabase SQL Editor, and check that SUPABASE_SECRET_KEY is the secret key, not the publishable one.",
    );
  }
  if (body.includes("PGRST205") || body.includes('"42P01"')) {
    return new Error("Supabase: table 'guides' not found. Run supabase.sql in the Supabase SQL Editor.");
  }
  if (res.status === 401) {
    return new Error("Supabase rejected the key. Check SUPABASE_SECRET_KEY (use the secret / service_role key, not the publishable / anon key).");
  }
  return new Error(`Supabase ${res.status}: ${body.slice(0, 300)}`);
}

export async function saveGuide(guide: Guide): Promise<string> {
  const id = newId();
  const sb = supabaseConfig();
  if (sb) {
    const problem = keyProblem(sb.key);
    if (problem) throw new Error(problem);
    const res = await fetch(`${sb.url}/rest/v1/guides`, {
      method: "POST",
      headers: { ...sbHeaders(sb.key), Prefer: "return=minimal" },
      body: JSON.stringify({ id, data: guide }),
    });
    if (!res.ok) throw await supabaseError(res);
    return id;
  }
  if (storageMode() === "none") throw new Error("Publishing needs SUPABASE_URL and SUPABASE_SECRET_KEY.");
  await fs.mkdir(LOCAL_DIR, { recursive: true });
  await fs.writeFile(path.join(LOCAL_DIR, `${id}.json`), JSON.stringify(guide));
  return id;
}

/**
 * Load a published guide. Published guides never change, so the result is cached
 * ("use cache"): the share page's metadata and body share one read, and Next.js's
 * Cache Components rules (no uncached fetch in generateMetadata) are satisfied.
 * Returns null only when the guide doesn't exist. Storage failures throw, so a
 * temporary Supabase outage is never cached as "not found".
 */
export async function getGuide(id: string): Promise<Guide | null> {
  "use cache";
  if (!/^[a-z0-9]{6,32}$/.test(id)) return null;
  const sb = supabaseConfig();
  if (sb) {
    const problem = keyProblem(sb.key);
    if (problem) throw new Error(problem);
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
