"use client";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LanguageMenu } from "@/app/language";
import { LoadoutButton } from "@/kit";
import { pages } from "./site";
import "./chrome.css";

export function Header() {
  const path = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <header className="top">
      <a className="skip" href="#main">
        Skip to the content
      </a>
      <div className="top-row">
        <Link className="mark" href="/" translate="no" aria-label="QRStudio">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={34} height={34} />
          <span>QRStudio</span>
        </Link>
        <nav aria-label="Main">
          <Link href="/faq/" aria-current={path.startsWith("/faq") ? "page" : undefined}>
            {pages[1].title}
          </Link>
        </nav>
        <div className="top-tools">
          <LanguageMenu />
          <button type="button" className="theme" aria-label="Change between light and dark" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
            <Sun className="sun" size={21} strokeWidth={2.25} aria-hidden />
            <Moon className="moon" size={21} strokeWidth={2.25} aria-hidden />
          </button>
          <LoadoutButton />
        </div>
      </div>
    </header>
  );
}
