import { expect, it } from "vitest";
import nextConfig from "@/next.config";

it("lets no other site show our pages inside its own, except the embed player", async () => {
  const rules = await nextConfig.headers!();
  const policy = (path: string) =>
    rules
      .filter(({ source }) => new RegExp(`^${source.replace(":path*", ".*")}$`).test(path))
      .flatMap(({ headers }) => headers.filter((h) => h.key === "Content-Security-Policy").map((h) => h.value));
  for (const path of ["/", "/studio", "/g/abc123def0", "/hi/library", "/embedded"]) {
    expect(policy(path), path).toEqual([expect.stringContaining("frame-ancestors 'self'")]);
  }
  expect(policy("/embed/abc123def0")).toEqual([expect.not.stringContaining("frame-ancestors")]);
});
