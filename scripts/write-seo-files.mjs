// Writes public/robots.txt and public/sitemap.xml from NEXT_PUBLIC_SITE_URL.
// Runs automatically before `dev` and `build` (see package.json).
// Plain files keep these working for both `next start` and static export.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Minimal .env loader so the URL can live in .env.local / .env.production.
for (const file of [".env.production.local", ".env.local", ".env.production", ".env"]) {
  const path = join(root, file);
  if (!existsSync(path)) continue;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = /^\s*NEXT_PUBLIC_SITE_URL\s*=\s*"?([^"#\s]+)"?/.exec(line);
    if (m && !process.env.NEXT_PUBLIC_SITE_URL) process.env.NEXT_PUBLIC_SITE_URL = m[1];
  }
}

const site = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

writeFileSync(join(root, "public", "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
writeFileSync(
  join(root, "public", "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${site}/</loc>
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`,
);
console.log(`SEO files written for ${site}`);
