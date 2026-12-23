import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    // Published guides stay crawlable so link previews work; they carry their own "noindex".
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    ...(base ? { sitemap: `${base}/sitemap.xml` } : {}),
  };
}
