"use client";
import { type RefObject, useEffect } from "react";

/**
 * One code, two places. At the top of the page it is as large as the screen; while the
 * tool below comes up, it gives way exactly as fast as you scroll, until it sits in its
 * place beside the tool (on phones: in a bar at the top). Only sizes change here; where
 * things stand is the style sheet's business.
 *
 * Sets these on the desk:
 * --code   the size of the code
 * --tall   wide windows: the height of its field, which fills the screen at first
 * --lift   wide windows: how far the column has to move up to show its lower end
 * --give   phones: what has to be filled up below the shrinking code
 * --p      phones: 0 large, 1 in the bar
 * data-moved   the code has begun to shrink
 * data-away    the words of the poster have made room for the ones beside the tool
 *
 * And this on the page, for the messages, which stand outside the desk:
 * --poster-low   wide windows: how high above the lower edge the last words of the poster begin
 *
 * `page`: what hangs there is a sheet of paper or stands on one. It may be higher than
 * wide, so its field takes all the room above the buttons.
 */
export function useDock(desk: RefObject<HTMLDivElement | null>, page: boolean): void {
  useEffect(() => {
    const root = desk.current;
    const find = (name: string) => root?.querySelector<HTMLElement>(name);
    const [hero, above, below, stage, sheet, side] = [".hero", ".hero-top", ".hero-low", ".stage", ".sheet", ".stage-low"].map(find);
    if (!root || !hero || !above || !below || !stage || !sheet || !side) return;
    const wide = matchMedia("(min-width: 960px)");
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const onPage = document.documentElement.style;
    let frame = 0;
    let big = 0;
    let small = 0;
    let tall = 0;
    let top = 0;
    let room = 0;
    let low = 0;
    let away = 0;
    let width = 0;

    const place = () => {
      frame = 0;
      const passed = Math.max(0, window.scrollY - top);
      const free = room - passed;
      const size = big <= small ? small : still.matches ? (free < big - 1 ? small : big) : Math.min(big, Math.max(small, free));
      const share = big > small ? (big - size) / (big - small) : 1;
      const set = (name: string, value: string) => root.style.setProperty(name, value);
      set("--code", `${size}px`);
      root.toggleAttribute("data-moved", share > 0.02);
      if (wide.matches) {
        const last = page ? Math.max(small, window.innerHeight - low) : small;
        const field = still.matches && size === small ? last : Math.max(size, last, Math.min(tall, free));
        set("--tall", `${field}px`);
        // Once the code has arrived, a column taller than the window moves on until its end is seen.
        const hidden = Math.max(0, last + low - window.innerHeight);
        set("--lift", `${-Math.min(hidden, Math.max(0, passed - (room - small)))}px`);
        // The button beside the tool is in sight by now, so the poster can let go of its own.
        root.toggleAttribute("data-away", window.innerHeight - field > Math.min(220, low - 30));
      } else {
        set("--give", `${big - size}px`);
        set("--p", share.toFixed(4));
        root.toggleAttribute("data-away", window.scrollY > away);
      }
    };
    const measure = () => {
      // Without these the sheet has the size the style sheet gives it at the top of the page.
      for (const name of ["--code", "--tall", "--lift", "--give", "--p"]) root.style.removeProperty(name);
      const scrolled = window.scrollY;
      if (wide.matches) {
        big = sheet.offsetWidth;
        tall = sheet.offsetHeight;
        small = stage.clientWidth;
        top = root.getBoundingClientRect().top + scrolled;
        room = hero.offsetHeight;
        low = side.offsetHeight;
        onPage.setProperty("--poster-low", `${Math.max(0, Math.round(window.innerHeight - below.getBoundingClientRect().top - scrolled))}px`);
      } else {
        big = sheet.offsetHeight;
        small = Number.parseFloat(getComputedStyle(root).getPropertyValue("--bar")) || 100;
        top = above.getBoundingClientRect().bottom + scrolled;
        room = big;
        // A little early: its lower edge is empty.
        away = below.getBoundingClientRect().bottom + scrolled - small - 24;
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
    // Words of another language, a late typeface or a new warning move everything below them.
    const heights = () => [above, below, hero, side].map((element) => element.offsetHeight).join();
    let known = heights();
    const watcher = new ResizeObserver(() => {
      const now = heights();
      if (now === known) return;
      known = now;
      measure();
    });
    for (const element of [above, below, hero, side]) watcher.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      window.removeEventListener("scroll", scrolled);
      window.removeEventListener("resize", resized);
      still.removeEventListener("change", measure);
      onPage.removeProperty("--poster-low");
    };
  }, [desk, page]);
}
