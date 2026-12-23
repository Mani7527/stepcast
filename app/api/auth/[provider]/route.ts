import { challenge, cookie, credentials, type Flow, FLOW_AGE_S, FLOW_COOKIE, isProvider, PROVIDERS, randomToken, readCookie, safeNext, seal } from "@/lib/auth";
import { dictionary } from "@/lib/i18n";
import { chooseLocale, LANG_COOKIE } from "@/lib/i18n/config";
import { siteUrl } from "@/lib/site";

/** Start signing in: remember a one-time state, then send the browser to Google or GitHub. */
export async function GET(req: Request, ctx: RouteContext<"/api/auth/[provider]">) {
  const { provider } = await ctx.params;
  const creds = isProvider(provider) ? credentials(provider) : null;
  if (!isProvider(provider) || !creds) {
    // Opened as a page, so people see this text itself.
    const lang = chooseLocale(readCookie(req, LANG_COOKIE), req.headers.get("accept-language"));
    const { errors } = (await dictionary(lang)).ui;
    return new Response(errors.noProvider, { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Language": lang } });
  }

  const url = new URL(req.url);
  const flow: Flow = { provider, state: randomToken(), verifier: randomToken(), next: safeNext(url.searchParams.get("next")) };
  const p = PROVIDERS[provider];
  const to = new URL(p.authorize);
  to.search = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: `${siteUrl() ?? url.origin}/api/auth/${provider}/callback`,
    response_type: "code",
    state: flow.state,
    code_challenge: challenge(flow.verifier),
    code_challenge_method: "S256",
    ...(p.scope ? { scope: p.scope } : {}),
  }).toString();
  return new Response(null, {
    status: 302,
    headers: { Location: to.href, "Set-Cookie": cookie(req, FLOW_COOKIE, seal("flow", flow, FLOW_AGE_S), FLOW_AGE_S), "Cache-Control": "no-store" },
  });
}
