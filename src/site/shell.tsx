"use client";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { Kit } from "@/kit";
import { setCurrentApp } from "@/kit/save";
import { pages } from "./site";

const app = "qrstudio";
// <Kit> says this too, but only when the page above it has been drawn. Until then
// "Send to…" would offer QRStudio itself, and the server's page would not match.
setCurrentApp(app);

/** What every page has around it: the theme, and the parts all Loadout apps share. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" disableTransitionOnChange>
      {children}
      <Kit app={app} pages={pages} />
    </ThemeProvider>
  );
}
