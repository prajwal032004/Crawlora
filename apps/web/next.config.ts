import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/**
 * Content-Security-Policy (production only; dev tooling needs eval).
 * - img-src https: — the Images tab previews images straight from audited sites.
 * - style/font https: — the sandboxed axe-core scan loads the audited page's own CSS for contrast checks.
 * - connect-src — our proxy, Google PageSpeed, Cloudflare DNS-over-HTTPS and the optional local companion.
 */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https:",
  "img-src 'self' data: blob: https: http:",
  "font-src 'self' data: https:",
  "connect-src 'self' https://www.googleapis.com https://cloudflare-dns.com http://127.0.0.1:* http://localhost:*",
  "frame-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self' https:", // the sandboxed axe scan sets <base href> to the audited page
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");
if (process.env.NODE_ENV === "production") securityHeaders.push({ key: "Content-Security-Policy", value: csp });

const config: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@sitelens/core"],
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/tour/:file+", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
    ];
  },
};

export default config;
