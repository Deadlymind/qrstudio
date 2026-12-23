/** Public address, used for canonical links, the sitemap, link previews and the first code on the page. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
/** The same without "https://", the way people say it. */
export const SITE_ADDRESS = SITE_URL.replace(/^https?:\/\//, "");
/** What the app's own codes hold: the start page in this design. Without the wish the server answers with the classic one. */
export const SITE_CODE = `${SITE_URL}?look=new`;

export const SITE_NAME = "QRStudio";
export const SITE_TITLE = "QRStudio: free QR code generator with logo, colours and PDF export";
export const SITE_DESCRIPTION =
  "Make a static QR code that never expires, style it with your logo and colours, see from how far away it reads, and print it as a poster, table tent or stickers. Free, no sign-up, everything stays in your browser.";

export const SOURCE_URL = "https://github.com/Deadlymind/qrstudio";
export const LOADOUT_URL = "https://deadlymind.com/loadout";

/** The pages the header, the footer and the command palette know. */
export const pages = [
  { href: "/", title: "QRStudio" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
] as const;
