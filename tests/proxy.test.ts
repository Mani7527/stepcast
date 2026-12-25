import { getRedirectUrl, getRewrittenUrl, isRewrite, unstable_doesMiddlewareMatch as matches } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "@/proxy";

const BASE = "http://localhost:3000";
/** Where a visit ends up: "→ /hi" for a redirect, else the page that is shown. */
function visit(path: string, { browser = "en", picked }: { browser?: string; picked?: string } = {}) {
  const res = proxy(
    new NextRequest(BASE + path, { headers: { "accept-language": browser, ...(picked ? { cookie: `stepcast_lang=${picked}` } : {}) } }),
  );
  const to = getRedirectUrl(res);
  if (to) return "→ " + to.replace(BASE, "");
  return isRewrite(res) ? getRewrittenUrl(res)!.replace(BASE, "") : path;
}

describe("language of an address", () => {
  it("shows English at plain addresses", () => {
    expect(visit("/")).toBe("/en");
    expect(visit("/studio?edit=a")).toBe("/en/studio?edit=a");
    expect(visit("/studio", { browser: "ta,ko;q=0.5" })).toBe("/en/studio");
  });
  it("sends everyone else to their language, keeping the rest of the address", () => {
    expect(visit("/", { browser: "hi-IN,hi;q=0.9,en;q=0.8" })).toBe("→ /hi");
    expect(visit("/studio?edit=a", { browser: "pt-PT" })).toBe("→ /pt-BR/studio?edit=a");
  });
  it("remembers a choice over the browser's language", () => {
    expect(visit("/studio", { browser: "hi", picked: "en" })).toBe("/en/studio");
    expect(visit("/studio", { browser: "en", picked: "ja" })).toBe("→ /ja/studio");
    expect(visit("/studio", { browser: "de", picked: "nonsense" })).toBe("→ /de/studio");
  });
  it("shows an address that names its language as it is", () => {
    expect(visit("/hi/studio", { browser: "de", picked: "ja" })).toBe("/hi/studio");
    expect(visit("/pt/studio")).toBe("→ /pt-BR/studio");
  });
  it("makes /en a way to ask for English", () => {
    const res = proxy(new NextRequest(`${BASE}/en/studio`, { headers: { "accept-language": "hi" } }));
    expect(getRedirectUrl(res)).toBe(`${BASE}/studio`);
    expect(res.cookies.get("stepcast_lang")?.value).toBe("en");
  });
  it("gives a published guide one address, shown in the reader's language", () => {
    expect(visit("/g/abc", { browser: "de" })).toBe("/de/g/abc");
    expect(visit("/embed/abc", { picked: "ar" })).toBe("/ar/embed/abc");
    expect(visit("/hi/g/abc")).toBe("→ /g/abc");
  });
  it("leaves the API and files alone", () => {
    const seen = (url: string) => matches({ config, nextConfig: {}, url });
    for (const path of ["/", "/studio", "/hi", "/g/abc", "/embed/abc", "/foo.png", "/apidocs"]) expect(seen(path), path).toBe(true);
    for (const path of ["/api/guides", "/_next/static/x.js", "/sample/hi/1.jpg", "/g/abc/img/0", "/g/abc/opengraph-image", "/hi/opengraph-image", "/icon.svg", "/favicon.ico", "/apple-icon.png", "/robots.txt", "/sitemap.xml", "/manifest.webmanifest"])
      expect(seen(path), path).toBe(false);
  });
});
