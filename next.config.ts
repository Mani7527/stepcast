import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";

/**
 * Pages are prerendered, so scripts can't carry a per-request nonce ('unsafe-inline' is needed for Next.js's own
 * inline scripts). User text is escaped before it reaches HTML; this policy is the second line of defence.
 */
const csp = (framing: string[]) =>
  [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.googleusercontent.com https://avatars.githubusercontent.com",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    `connect-src 'self' data: blob:${dev ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...framing,
  ].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Nothing of a guide is kept in memory between requests: an edit or deletion reaches only the server instance that
  // handled it, and the others would go on showing the old one.
  cacheMaxMemorySize: 0,
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self), display-capture=(self)" },
        ],
      },
      // Only the embed player may be shown inside other pages. It gets no directive for that, because even "*" leaves out
      // files opened from disk, sandboxed frames and apps with an address scheme of their own.
      { source: "/((?!embed/).*)", headers: [{ key: "Content-Security-Policy", value: csp(["frame-ancestors 'self'"]) }] },
      { source: "/embed/:path*", headers: [{ key: "Content-Security-Policy", value: csp([]) }] },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
