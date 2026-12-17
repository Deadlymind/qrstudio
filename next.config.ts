import type { NextConfig } from "next";

/** Set STATIC_EXPORT=1 (or run `npm run build:static`) to emit a plain static site into ./out. */
const staticExport = process.env.STATIC_EXPORT === "1";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // Geolocation is only used by the optional "Use my current location" button.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), interest-cohort=()" },
];

const nextConfig: NextConfig = {
  // Cache Components and Partial Prefetching are not supported by static export.
  cacheComponents: !staticExport,
  partialPrefetching: !staticExport,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  ...(staticExport
    ? { output: "export" as const, images: { unoptimized: true } }
    : {
        // Applied by `next start` / Vercel. For static hosts, see README.
        async headers() {
          return [{ source: "/:path*", headers: securityHeaders }];
        },
      }),
};

export default nextConfig;
