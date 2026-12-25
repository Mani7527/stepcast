import { cookie, credentials, type Flow, FLOW_COOKIE, PROVIDERS, readCookie, seal, SESSION_AGE_S, SESSION_COOKIE, unseal, type User } from "@/lib/auth";
import { siteUrl } from "@/lib/site";

/** Back from Google or GitHub: check the state, swap the code for a profile, set the session cookie. */
export async function GET(req: Request, ctx: RouteContext<"/api/auth/[provider]/callback">) {
  const { provider } = await ctx.params;
  const url = new URL(req.url);
  const base = siteUrl() ?? url.origin;
  const go = (path: string, cookies: string[] = []) => {
    const headers = new Headers({ Location: `${base}${path}`, "Cache-Control": "no-store" });
    for (const c of [cookie(req, FLOW_COOKIE, "", 0), ...cookies]) headers.append("Set-Cookie", c);
    return new Response(null, { status: 302, headers });
  };

  const flow = unseal<Flow>("flow", readCookie(req, FLOW_COOKIE));
  /** Back to where signing in started, which is in the right language, to say how it went. */
  const sorry = (why: "failed" | "cancelled") => {
    const [path] = (flow?.next ?? "/library").split("?");
    return go(`${path}?signin=${why}`);
  };
  const code = url.searchParams.get("code");
  if (!flow || flow.provider !== provider || !code || url.searchParams.get("state") !== flow.state) {
    // Also where "Cancel" on the provider's page ends up.
    return sorry(url.searchParams.get("error") === "access_denied" ? "cancelled" : "failed");
  }
  try {
    const p = PROVIDERS[flow.provider];
    const { clientId, clientSecret } = credentials(flow.provider)!;
    const res = await fetch(p.token, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: clientId,
        client_secret: clientSecret,
        code,
        code_verifier: flow.verifier,
        redirect_uri: `${base}/api/auth/${flow.provider}/callback`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const token = (await res.json().catch(() => null))?.access_token;
    if (typeof token !== "string") throw new Error(`Token exchange failed (${res.status})`);
    const { sub, name, picture } = await p.profile(token);
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(sub)) throw new Error("Unexpected account id");
    const user: User = {
      id: `${flow.provider}:${sub}`,
      name: String(name).slice(0, 80),
      picture: typeof picture === "string" && picture.startsWith("https://") && picture.length < 500 ? picture : null,
    };
    return go(flow.next, [cookie(req, SESSION_COOKIE, seal("session", user, SESSION_AGE_S), SESSION_AGE_S)]);
  } catch (e) {
    console.error("Sign-in failed:", (e as Error).message);
    return sorry("failed");
  }
}
