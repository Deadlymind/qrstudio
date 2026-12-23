# QRStudio

**Live site: [qrstudio.deadlymind.com](https://qrstudio.deadlymind.com)**

A free, private QR code generator and design studio. Every code is generated in the browser — no backend,
no database, no accounts, no analytics. Codes are **static**: the content is encoded directly in the pattern,
so they never expire.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and the new one. The button in the header changes between them, and a cookie remembers the choice. This branch holds the classic design; the new one is in the branch [`new-design`](https://github.com/Deadlymind/qrstudio/tree/new-design). `.github/workflows/publish.yml` builds both and publishes them together, and `src/design/` explains how the change works.

## Features

**10 content types**, each encoded in the standard format phone cameras read natively:

| Type     | Payload                                      |
| -------- | -------------------------------------------- |
| Website  | `https://…` (scheme added automatically)     |
| Text     | raw UTF-8 text                               |
| Wi-Fi    | `WIFI:T:WPA;S:…;P:…;H:true;;` (escaped)      |
| Email    | `mailto:` with subject/body                  |
| Phone    | `tel:`                                       |
| SMS      | `SMSTO:number:message`                       |
| WhatsApp | `https://wa.me/<digits>?text=…`              |
| Contact  | vCard 3.0                                    |
| Location | `geo:lat,lng` (+ optional label)             |
| Event    | iCalendar `VEVENT` (timed in UTC, or all-day) |

All inputs are validated (URLs, emails, phone numbers, WPA/WEP key lengths, coordinate ranges, event end after
start, max lengths, and overall QR capacity).

**Design:** solid / linear / radial gradients for dots and background, transparent background, 6 dot patterns,
6 corner-frame and 6 corner-center styles, separate corner colors, logo upload (drag & drop, downscaled locally),
logo size and clear space, hide dots behind logo, error correction L/M/Q/H, quiet zone in modules, 12 preset
templates.

**Scannability:** live warnings for low contrast, inverted colors, narrow quiet zone, logos with low error
correction, dense codes, small exports and transparent backgrounds — most with one-click fixes. On every change
the rendered image is also **decoded with an independent reader (jsQR)** and compared byte-for-byte with the
intended content; the result shows as a "Scan check" badge.

**Export:** PNG, SVG (vector, logo embedded), JPEG (always opaque), WebP; 128–4096 px; copy PNG to clipboard.
**Saved designs** live in `localStorage`: open/edit, duplicate, rename, quick-download, delete.

**Site:** light/dark/system theme, responsive layout with a floating mini preview on mobile, SEO landing page with
FAQ, JSON-LD (`WebApplication` + `FAQPage`), Open Graph image, sitemap, robots, web manifest.

## Tech stack

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS v4 · shadcn/ui (Base UI) ·
[qr-code-styling](https://github.com/kozakdenys/qr-code-styling) · jsQR · Lucide · next-themes.

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

| Script               | What it does                                                         |
| -------------------- | -------------------------------------------------------------------- |
| `npm run dev`        | Dev server                                                           |
| `npm run lint`       | ESLint                                                               |
| `npm run typecheck`  | `tsc --noEmit`                                                       |
| `npm run check:qr`   | Encodes every content type, renders the matrix and decodes it with jsQR; also checks validation rejects bad input |
| `npm run build`      | Production build (server / Vercel)                                   |
| `npm run build:static` | Fully static export into `./out`                                   |
| `npm run seo`        | Regenerates `public/robots.txt` and `public/sitemap.xml` (runs automatically before `dev`/`build`) |

## Configuration

One optional environment variable:

```bash
# .env.production (or your host's env settings)
NEXT_PUBLIC_SITE_URL=https://qr.yourdomain.com
```

It sets canonical URLs, Open Graph URLs, `robots.txt` and `sitemap.xml`. Without it, `http://localhost:3000` is
used — **set it before deploying** so search engines get the right URLs.

## Deployment

Every route is prerendered as static content, so any of these work.

### Vercel (simplest)

1. Push the repo to GitHub/GitLab/Bitbucket and import it at vercel.com/new (framework is auto-detected).
2. Add `NEXT_PUBLIC_SITE_URL` under *Settings → Environment Variables*.
3. Deploy. Security headers from `next.config.ts` are applied automatically.

Or from the CLI: `npx vercel --prod`.

### Any Node host (Docker, Railway, Render, Fly.io, a VPS)

```bash
npm ci
NEXT_PUBLIC_SITE_URL=https://qr.yourdomain.com npm run build
npm start            # serves on $PORT or 3000
```

### Static hosting (Netlify, Cloudflare Pages, GitHub Pages, S3 + CloudFront, nginx)

```bash
NEXT_PUBLIC_SITE_URL=https://qr.yourdomain.com npm run build:static
```

Upload the `out/` folder. Build settings for most static hosts: build command `npm run build:static`,
output directory `out`.

Notes for static mode:

- Cache Components are switched off automatically (not supported by static export).
- `npm run build:static` ends by running `scripts/fix-export.mjs`. Next.js 16 writes the per-segment prefetch files into nested folders when the build runs on Windows, so the browser asks for files that are not there. The script renames them to the expected file names. It does nothing on macOS and Linux, where the export is already correct.
- `next.config.ts` headers are not applied — set them at the host if you want them, e.g. Netlify `_headers`:

  ```
  /*
    X-Content-Type-Options: nosniff
    Referrer-Policy: strict-origin-when-cross-origin
    X-Frame-Options: SAMEORIGIN
    Permissions-Policy: camera=(), microphone=(), geolocation=(self)
  ```
- To serve from a sub-path (e.g. GitHub Pages project sites), add `basePath: "/repo-name"` to `next.config.ts`.

## Privacy & tracking

- No analytics, no tracking cookies and no third-party requests at runtime. One cookie remembers the design if somebody changes it. Fonts are self-hosted by `next/font` at build time.
- Logos are read with `FileReader`/canvas and never uploaded. "Use my current location" uses the browser
  Geolocation API only when clicked.
- Saved designs are stored under the `qrstudio:designs:v1` key in `localStorage`; clearing browser data removes them.
- Next.js collects anonymous CLI telemetry during builds; disable with `npx next telemetry disable` if you wish.

## Project structure

```
src/
  app/                  layout, landing page, FAQ, icon, OG image
  components/
    studio/             studio orchestrator, content form, design tabs, preview/export, templates, history
    site/               header, footer, theme toggle
    ui/                 shadcn/ui components
  hooks/use-qr-image.ts atomic SVG preview rendering
  lib/
    qr/content.ts       content types, validation, payload encoders
    qr/design.ts        design model, templates, qr-code-styling options, matrix sizing
    qr/scannability.ts  contrast & scannability analysis
    qr/verify.ts        jsQR decode check
    qr/render.ts        export to PNG/SVG/JPEG/WebP, logo processing
    storage.ts          localStorage persistence
scripts/
  check-qr.ts           round-trip test for all content types
  write-seo-files.mjs   robots.txt / sitemap.xml generator
  fix-export.mjs        renames prefetch files that a static export built on Windows puts in nested folders
```

## Implementation notes

- **Unicode:** qr-code-styling encodes strings as Latin-1, which corrupts accents, CJK and emoji. Payloads are
  converted to a UTF-8 byte string first (`toUtf8ByteString`), verified by `npm run check:qr`.
- **Quiet zone** is configured in modules, not pixels, so it stays proportional at every export size.
- **Logo size** is the share of the error-correction budget the logo may hide; qr-code-styling sizes the image
  so hidden modules ≤ `logoSize × recovery%`. Adding a logo raises error correction to High automatically.
- **JPEG** has no alpha channel, so transparent designs are exported on white.
