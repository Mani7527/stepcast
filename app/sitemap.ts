import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl() ?? "http://localhost:3000";
  return ["", "/studio", "/example", "/privacy", "/terms"].map((path) => ({ url: `${base}${path}` }));
}
