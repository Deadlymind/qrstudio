// Writes public/robots.txt and public/sitemap.xml from NEXT_PUBLIC_SITE_URL.
// Runs automatically before `dev` and `build` (see package.json).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pages = ["/", "/faq/", "/privacy/"];

// Minimal .env loader so the URL can live in .env.local / .env.production.
for (const file of [".env.production.local", ".env.local", ".env.production", ".env"]) {
  const path = join(root, file);
  if (!existsSync(path)) continue;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const found = /^\s*NEXT_PUBLIC_SITE_URL\s*=\s*"?([^"#\s]+)"?/.exec(line);
    if (found && !process.env.NEXT_PUBLIC_SITE_URL) process.env.NEXT_PUBLIC_SITE_URL = found[1];
  }
}

const site = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
const entries = pages.map((page) => `  <url>\n    <loc>${site}${page}</loc>\n  </url>\n`).join("");

writeFileSync(join(root, "public", "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
writeFileSync(join(root, "public", "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}</urlset>\n`);
console.log(`SEO files written for ${site}`);
