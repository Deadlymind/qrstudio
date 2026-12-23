import { LanguageMenu } from "../../app/language";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { ThemeToggle } from "./theme-toggle";

export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <defs>
        <linearGradient id="qs-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f46e5" />
          <stop offset="0.6" stopColor="#a21caf" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#qs-g)" />
      <rect x="6.5" y="6.5" width="8" height="8" rx="2.5" fill="none" stroke="#fff" strokeWidth="2" />
      <rect x="9.25" y="9.25" width="2.5" height="2.5" rx="0.8" fill="#fff" />
      <rect x="17.5" y="6.5" width="8" height="8" rx="2.5" fill="none" stroke="#fff" strokeWidth="2" />
      <rect x="20.25" y="9.25" width="2.5" height="2.5" rx="0.8" fill="#fff" />
      <rect x="6.5" y="17.5" width="8" height="8" rx="2.5" fill="none" stroke="#fff" strokeWidth="2" />
      <rect x="9.25" y="20.25" width="2.5" height="2.5" rx="0.8" fill="#fff" />
      <circle cx="19" cy="19" r="1.5" fill="#fff" />
      <circle cx="24" cy="19" r="1.5" fill="#fff" />
      <circle cx="19" cy="24" r="1.5" fill="#fff" />
      <circle cx="24" cy="24" r="1.5" fill="#fff" opacity="0.6" />
    </svg>
  );
}

const NAV = [
  { href: "#studio", label: "Studio" },
  { href: "#saved", label: "Saved" },
  { href: "#features", label: "Features" },
  { href: "#faq", label: "FAQ" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-background/75 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Link translate="no" href="/" className="flex items-center gap-2 font-heading text-lg font-bold tracking-tight">
          <LogoMark />
          QRStudio
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 text-sm md:flex">
          {NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              className="rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {n.label}
            </a>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-2">
          {/* On tablets the longest languages have no room for it beside the design button. */}
          <span className="hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs text-muted-foreground sm:flex md:max-[790px]:[&:is(:lang(fr),:lang(ru))]:hidden md:max-[845px]:[&:lang(es)]:hidden">
            <ShieldCheck className="size-3.5 text-success" /> 100% in-browser
          </span>
          <LanguageMenu />

          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t bg-muted/30">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr]">
        <div className="space-y-3">
          <Link translate="no" href="/" className="flex items-center gap-2 font-heading text-lg font-bold">
            <LogoMark className="size-6" /> QRStudio
          </Link>
          <p className="max-w-sm text-sm text-muted-foreground">
            A free, private QR code studio. Every code is generated in your browser — no accounts, no tracking, no
            expiry dates.
          </p>
        </div>
        <div>
          <h2 className="mb-3 font-sans text-sm font-semibold">Studio</h2>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li><a className="hover:text-foreground" href="#studio">Create a QR code</a></li>
            <li><a className="hover:text-foreground" href="#saved">Saved designs</a></li>
            <li><a className="hover:text-foreground" href="#types">QR code types</a></li>
          </ul>
        </div>
        <div>
          <h2 className="mb-3 font-sans text-sm font-semibold">Learn</h2>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li><a className="hover:text-foreground" href="#features">Features</a></li>
            <li><a className="hover:text-foreground" href="#faq">FAQ</a></li>
            <li><a className="hover:text-foreground" href="#privacy">Privacy</a></li>
            <li><a className="hover:text-foreground" href="https://deadlymind.com/loadout">More free tools</a></li>
            <li><a className="hover:text-foreground" href="https://github.com/Deadlymind/qrstudio">Source on GitHub</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-muted-foreground sm:px-6">
          QR Code is a registered trademark of DENSO WAVE INCORPORATED. QRStudio is free to use for personal and
          commercial projects.
        </p>
      </div>
    </footer>
  );
}
