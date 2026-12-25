// Sign-in with Google or GitHub (OAuth 2.0 authorization code flow with PKCE), and a signed session cookie.
// There is no user table: the cookie carries the name and picture, and guides store only "<provider>:<id>".
// A provider appears in the UI once its client id and secret are set; with none set, StepCast works without accounts.

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export interface User {
  /** "google:1234" or "github:1234": also the owner_id of this person's guides. */
  id: string;
  name: string;
  picture: string | null;
}

export type ProviderId = "google" | "github";

interface Provider {
  label: string;
  authorize: string;
  token: string;
  scope: string;
  env: [id: string, secret: string];
  profile(accessToken: string): Promise<Omit<User, "id"> & { sub: string }>;
}

async function getJson(url: string, accessToken: string) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json", "User-Agent": "StepCast" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Profile request failed (${res.status})`);
  return res.json();
}

// Only a name and picture are requested: no email address, no access to anything else.
export const PROVIDERS: Record<ProviderId, Provider> = {
  google: {
    label: "Google",
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    scope: "openid profile",
    env: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    async profile(t) {
      const p = await getJson("https://openidconnect.googleapis.com/v1/userinfo", t);
      return { sub: String(p.sub), name: p.name || "Google", picture: p.picture ?? null };
    },
  },
  github: {
    label: "GitHub",
    authorize: "https://github.com/login/oauth/authorize",
    token: "https://github.com/login/oauth/access_token",
    scope: "",
    env: ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"],
    async profile(t) {
      const p = await getJson("https://api.github.com/user", t);
      return { sub: String(p.id), name: p.name || p.login || "GitHub", picture: p.avatar_url ?? null };
    },
  },
};

export const isProvider = (v: string): v is ProviderId => Object.hasOwn(PROVIDERS, v);

export function credentials(id: ProviderId): { clientId: string; clientSecret: string } | null {
  const [a, b] = PROVIDERS[id].env.map((n) => process.env[n]?.trim());
  return a && b ? { clientId: a, clientSecret: b } : null;
}

export const enabledProviders = () =>
  (Object.keys(PROVIDERS) as ProviderId[]).filter(credentials).map((id) => ({ id, label: PROVIDERS[id].label }));

/**
 * Key for signing cookies. SESSION_SECRET if set; otherwise derived from a provider's client secret, which is just
 * as private, so accounts need no extra setup. Null when accounts are off: then no cookie is ever valid.
 */
function signingKey(): Buffer | null {
  const base =
    process.env.SESSION_SECRET?.trim() || credentials("google")?.clientSecret || credentials("github")?.clientSecret;
  return base ? createHash("sha256").update(`stepcast-session:${base}`).digest() : null;
}

/** `payload` + expiry as a tamper-proof string. `purpose` stops one kind of cookie being used as another. */
export function seal(purpose: string, payload: unknown, maxAgeS: number, now = Date.now()): string {
  const key = signingKey();
  if (!key) throw new Error("Accounts are not configured");
  const body = Buffer.from(JSON.stringify({ d: payload, e: now + maxAgeS * 1000 })).toString("base64url");
  return `${body}.${createHmac("sha256", key).update(`${purpose}.${body}`).digest("base64url")}`;
}

export function unseal<T>(purpose: string, value: string | undefined, now = Date.now()): T | null {
  const key = signingKey();
  const [body, mac, extra] = (value ?? "").split(".");
  if (!key || !body || !mac || extra !== undefined) return null;
  const want = createHmac("sha256", key).update(`${purpose}.${body}`).digest();
  const got = Buffer.from(mac, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const { d, e } = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return typeof e === "number" && e > now ? (d as T) : null;
  } catch {
    return null;
  }
}

export const SESSION_COOKIE = "stepcast_session";
export const FLOW_COOKIE = "stepcast_signin";
export const SESSION_AGE_S = 60 * 60 * 24 * 60;
export const FLOW_AGE_S = 60 * 10;

/** What we remember between sending someone to the provider and their return. */
export interface Flow {
  provider: ProviderId;
  state: string;
  verifier: string;
  next: string;
}

export function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
}

export function cookie(req: Request, name: string, value: string, maxAgeS: number): string {
  const secure = new URL(req.url).protocol === "https:" || Boolean(process.env.VERCEL);
  // Lax: sent when returning from the provider, never on another site's POST/PUT/DELETE (which blocks CSRF).
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeS}${secure ? "; Secure" : ""}`;
}

export const currentUser = (req: Request) => unseal<User>("session", readCookie(req, SESSION_COOKIE));

/** Only paths on this site: "//evil.com", "/\evil.com" and full URLs would send people elsewhere after sign-in. */
export function safeNext(v: string | null): string {
  return v && /^\/(?![/\\])[\w\-./?=&%]*$/.test(v) ? v : "/library";
}

export const randomToken = () => randomBytes(32).toString("base64url");
export const challenge = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");
