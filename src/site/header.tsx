"use client";
import { Menu, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { LanguageMenu } from "@/app/language";
import { DesignSwitch } from "@/design/DesignSwitch";
import { LoadoutButton } from "@/kit";
import { pages } from "./site";
import "./chrome.css";

export function Header() {
  const path = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const menu = useRef<HTMLElement>(null);
  const here = path.replace(/\/?$/, "/");
  return (
    <header className="top">
      <a className="skip" href="#main">
        Skip to the content
      </a>
      <div className="top-row">
        <Link className="mark" href="/" translate="no" aria-label="QRStudio">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/kit/icons/qrstudio.svg" alt="" width={34} height={34} />
          <span>QRStudio</span>
        </Link>
        {/* One name in the row; on phones all of them, and the other design, behind a button. */}
        <nav ref={menu} id="pages" popover="auto" className="top-pages" aria-label="Main">
          {pages.map(({ href, title }) => (
            <Link key={href} href={href} aria-current={here === href ? "page" : undefined} onClick={() => menu.current?.matches(":popover-open") && menu.current.hidePopover()}>
              {title}
            </Link>
          ))}
          <DesignSwitch here="new" row />
        </nav>
        <div className="top-tools">
          <DesignSwitch here="new" />
          <LanguageMenu />
          <button type="button" className="theme" aria-label="Change between light and dark" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
            <Sun className="sun" size={21} strokeWidth={2.25} aria-hidden />
            <Moon className="moon" size={21} strokeWidth={2.25} aria-hidden />
          </button>
          <button type="button" className="top-menu" popoverTarget="pages" aria-label="Open menu">
            <Menu size={23} strokeWidth={2.25} aria-hidden />
          </button>
          <LoadoutButton />
        </div>
      </div>
    </header>
  );
}
