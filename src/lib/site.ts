/** Public site URL, used for canonical links, sitemap and Open Graph. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

export const SITE_NAME = "QRStudio";
export const SITE_TITLE = "QRStudio — Free QR Code Generator with Logo, Colors & SVG Export";
export const SITE_DESCRIPTION =
  "Create beautiful, static QR codes that never expire. Add your logo, gradients and custom shapes, then download PNG, SVG or JPEG in high resolution. Free, private, no sign-up — everything runs in your browser.";
