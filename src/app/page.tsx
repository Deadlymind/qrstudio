import {
  Download,
  Fingerprint,
  Infinity as InfinityIcon,
  Layers,
  Palette,
  ScanLine,
  ShieldCheck,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { SiteFooter, SiteHeader } from "@/components/site/site-chrome";
import { Studio } from "@/components/studio/studio";
import { EmphasizedMessage } from "@/components/studio/messages";
import { DesignNote } from "@/design/DesignSwitch";
import { CONTENT_ICONS } from "@/lib/qr/icons";
import { CONTENT_TYPES } from "@/lib/qr/content";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { FAQ } from "./faq";

const FEATURES = [
  {
    icon: Palette,
    title: "Colors & gradients",
    body: "Solid, linear and radial fills for the pattern, finder corners and background — or go fully transparent.",
  },
  {
    icon: Layers,
    title: "Shapes that feel on-brand",
    body: "Square, rounded, dotted and classy patterns with independent corner frame and center styles.",
  },
  {
    icon: Sparkles,
    title: "Logo in the middle",
    body: "Drop in your logo, size it and set clear space. Error correction adjusts so it keeps scanning.",
  },
  {
    icon: ScanLine,
    title: "Built-in scan check",
    body: "Every change is decoded by an independent QR reader in your browser, with contrast and density warnings.",
  },
  {
    icon: Download,
    title: "Print-ready exports",
    body: "PNG, JPEG and WebP up to 4096 px, plus true vector SVG. Copy straight to your clipboard.",
  },
  {
    icon: InfinityIcon,
    title: "Never expires",
    body: "Your content is stored directly in the QR code. No redirect service or subscription is required.",
  },
  {
    icon: Fingerprint,
    title: "Private by design",
    body: "No server, no account, no tracking. Your Wi-Fi passwords and logos never leave your device.",
  },
  {
    icon: WandSparkles,
    title: "Templates & history",
    body: "Start from curated presets, then save, duplicate and re-edit designs stored locally in your browser.",
  },
];

const TYPE_COPY: Record<string, string> = {
  url: "Link to any web page, menu, portfolio or app store listing.",
  text: "Show a note, serial number or message — no internet needed.",
  wifi: "Guests join your network by pointing their camera. No typing.",
  email: "Open a new email with the address, subject and body pre-filled.",
  phone: "Start a call to your business or support line in one tap.",
  sms: "Open a text message with the number and message ready to send.",
  whatsapp: "Start a WhatsApp chat with an optional pre-written message.",
  vcard: "Share a contact card that saves name, phone, email and address.",
  geo: "Drop a pin in the phone's map app — perfect for venues and events.",
  event: "Add an event with time and location straight to the calendar.",
};

function JsonLd() {
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: SITE_NAME,
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      applicationCategory: "DesignApplication",
      operatingSystem: "Any (web browser)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      featureList: FEATURES.map((f) => f.title),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ];
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

export default function Home() {
  return (
    <>
      <JsonLd />
      <SiteHeader />
      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-[520px] max-w-5xl rounded-full bg-gradient-to-tr from-indigo-500/20 via-fuchsia-500/15 to-orange-400/20 blur-3xl"
          />
          <div className="bg-dot-grid pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
          <div className="mx-auto max-w-7xl px-4 pt-14 pb-10 text-center sm:px-6 sm:pt-20">
            <p className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border bg-background/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
              <ShieldCheck className="size-3.5 text-success" />
              Free forever · No sign-up · Codes never expire
            </p>
            <h1 className="mx-auto max-w-4xl text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl">
              <EmphasizedMessage
                text="The QR code studio for beautiful, scannable codes"
                phrase="beautiful, scannable"
                gradient
              />
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base text-pretty text-muted-foreground sm:text-lg">
              Generate QR codes for links, Wi-Fi, contacts, events and more. Style them with your colors and logo,
              check they scan, and export print-ready PNG, SVG or JPEG — all privately in your browser.
            </p>
          </div>
        </section>

        {/* Studio */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <Studio />
        </div>

        {/* Features */}
        <section id="features" aria-labelledby="features-title" className="mx-auto mt-28 max-w-7xl scroll-mt-20 px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold text-primary">Why QRStudio</p>
            <h2 id="features-title" className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Professional QR design, without the subscription
            </h2>
            <p className="mt-3 text-muted-foreground">
              Most &ldquo;free&rdquo; generators make dynamic codes that stop working when a trial ends. QRStudio
              makes static codes you own outright.
            </p>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-2xl border bg-card p-5 transition-shadow hover:shadow-md">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-4 font-sans text-base font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Types */}
        <section id="types" aria-labelledby="types-title" className="mx-auto mt-28 max-w-7xl scroll-mt-20 px-4 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
            <div>
              <p className="text-sm font-semibold text-primary">10 QR code types</p>
              <h2 id="types-title" className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                A QR code for every job
              </h2>
              <p className="mt-3 text-muted-foreground">
                Each type uses the standard format that iPhone and Android cameras understand natively — no app
                needed to scan.
              </p>
              <a
                href="#studio"
                className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
              >
                Start creating
              </a>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {CONTENT_TYPES.map((t) => {
                const Icon = CONTENT_ICONS[t.id];
                return (
                  <li key={t.id} className="flex gap-3 rounded-xl border bg-card p-4">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                      <Icon className="size-4.5" />
                    </span>
                    <div>
                      <h3 className="font-sans text-sm font-semibold">{`${t.label} QR code`}</h3>
                      <p className="mt-0.5 text-sm text-muted-foreground">{TYPE_COPY[t.id]}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* How it works + privacy */}
        <section id="privacy" aria-labelledby="how-title" className="mx-auto mt-28 max-w-7xl scroll-mt-20 px-4 sm:px-6">
          <div className="overflow-hidden rounded-3xl border bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-8 text-white sm:p-12">
            <h2 id="how-title" className="text-3xl font-bold tracking-tight sm:text-4xl">
              Three steps. Zero servers.
            </h2>
            <ol className="mt-8 grid gap-6 sm:grid-cols-3">
              {[
                ["Add your content", "Pick a type and fill in the details. Inputs are validated as you type."],
                ["Design it", "Choose a template or fine-tune colors, shapes, logo and margins with a live preview."],
                ["Check & export", "Watch the scan check pass, then download PNG, SVG or JPEG — or copy it."],
              ].map(([title, body], i) => (
                <li key={title} className="rounded-2xl bg-white/10 p-5 backdrop-blur">
                  <span className="font-mono text-sm text-white/70">0{i + 1}</span>
                  <h3 className="mt-2 font-sans text-lg font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-white/80">{body}</p>
                </li>
              ))}
            </ol>
            <p className="mt-8 max-w-3xl text-sm text-white/85">
              <strong className="text-white">Privacy:</strong> QRStudio has no backend, no database, no accounts
              and no analytics. Codes are rendered with JavaScript on your device, and saved designs are kept in your
              browser&apos;s local storage — clearing your browser data removes them.
            </p>
            <DesignNote className="mt-3 max-w-3xl text-sm text-white/85" />
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" aria-labelledby="faq-title" className="mx-auto mt-28 max-w-3xl scroll-mt-20 px-4 sm:px-6">
          <div className="text-center">
            <p className="text-sm font-semibold text-primary">FAQ</p>
            <h2 id="faq-title" className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Questions, answered
            </h2>
          </div>
          <Accordion className="mt-10 rounded-2xl border bg-card px-5">
            {FAQ.map((f) => (
              <AccordionItem key={f.q} value={f.q}>
                <AccordionTrigger className="py-4 text-start text-base font-medium">{f.q}</AccordionTrigger>
                <AccordionContent className="pb-4 text-sm leading-relaxed text-muted-foreground">{f.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
