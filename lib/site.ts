/**
 * Public base URL of the deployed site, without a trailing slash, or null when unknown (local dev).
 * NEXT_PUBLIC_SITE_URL wins (set it once you add a custom domain); otherwise Vercel's production
 * domain, which Vercel exposes automatically, so links made on preview deployments still work for
 * everyone (preview URLs sit behind Vercel's login by default).
 */
export function siteUrl(): string | null {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  if (explicit) return explicit;
  const prod = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return prod ? `https://${prod}` : null;
}

/** Base URL for links to share, in the browser: the public site, else wherever this page is running. */
export const shareBase = () => siteUrl() ?? location.origin;
