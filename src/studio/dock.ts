"use client";
import { type RefObject, useEffect } from "react";

/**
 * One code, two places. At the top of the page it is as large as the screen; while the
 * tool below comes up, it gives way exactly as fast as you scroll, until it sits in its
 * place beside the tool (on phones: in a bar at the top). Only sizes change here; where
 * things stand is the style sheet's business.
 *
 * Sets --code (its size), --give (what a phone has to fill up below it), --p (0 large, 1 docked)
 * and data-docked on the desk.
 */
export function useDock(desk: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const root = desk.current;
    const hero = root?.querySelector<HTMLElement>(".hero");
    const above = root?.querySelector<HTMLElement>(".hero-top");
    const stage = root?.querySelector<HTMLElement>(".stage");
    const sheet = root?.querySelector<HTMLElement>(".sheet");
    if (!root || !hero || !above || !stage || !sheet) return;
    const wide = matchMedia("(min-width: 960px)");
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let big = 0;
    let small = 0;
    let top = 0;
    let room = 0;
    let width = 0;

    const place = () => {
      frame = 0;
      const passed = Math.max(0, window.scrollY - top);
      const free = room - passed;
      const size = big <= small ? small : still.matches ? (free < big - 1 ? small : big) : Math.min(big, Math.max(small, free));
      const share = big > small ? (big - size) / (big - small) : 1;
      root.style.setProperty("--code", `${size}px`);
      root.style.setProperty("--give", `${big - size}px`);
      root.style.setProperty("--p", share.toFixed(4));
      root.toggleAttribute("data-docked", share > 0.985);
    };
    const measure = () => {
      // Without --code the sheet has the size the style sheet gives it at the top of the page.
      for (const name of ["--code", "--give", "--p"]) root.style.removeProperty(name);
      const at = root.getBoundingClientRect().top + window.scrollY;
      big = sheet.offsetHeight;
      if (wide.matches) {
        small = stage.clientWidth;
        top = at;
        room = hero.offsetHeight;
      } else {
        small = Number.parseFloat(getComputedStyle(root).getPropertyValue("--bar")) || 100;
        top = above.getBoundingClientRect().bottom + window.scrollY;
        room = big;
      }
      place();
    };
    const scrolled = () => {
      frame ||= requestAnimationFrame(place);
    };
    const resized = () => {
      // Phones change the height of the window while scrolling; that alone moves nothing.
      if (!wide.matches && window.innerWidth === width) return;
      width = window.innerWidth;
      measure();
    };
    measure();
    width = window.innerWidth;
    window.addEventListener("scroll", scrolled, { passive: true });
    window.addEventListener("resize", resized);
    still.addEventListener("change", measure);
    // Words of another language or a late typeface move everything below them.
    const watcher = new ResizeObserver(() => {
      const next = wide.matches ? hero.offsetHeight : above.getBoundingClientRect().bottom + window.scrollY;
      if (Math.abs(next - (wide.matches ? room : top)) > 0.5) measure();
    });
    watcher.observe(above);
    watcher.observe(hero);
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      window.removeEventListener("scroll", scrolled);
      window.removeEventListener("resize", resized);
      still.removeEventListener("change", measure);
    };
  }, [desk]);
}
