"use client";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";

/** Moves a row of posters by as many as fit the window, for hands without a wheel that goes sideways. */
export function StripButtons({ strip }: { /** The id of the row. */ strip: string }) {
  const [at, setAt] = useState({ first: true, last: false });
  useEffect(() => {
    const row = document.getElementById(strip);
    if (!row) return;
    const look = () => {
      // From right to left the way counts down from zero.
      const passed = Math.abs(row.scrollLeft);
      const [first, last] = [passed < 8, passed + row.clientWidth > row.scrollWidth - 8];
      setAt((before) => (before.first === first && before.last === last ? before : { first, last }));
    };
    row.addEventListener("scroll", look, { passive: true });
    return () => row.removeEventListener("scroll", look);
  }, [strip]);
  const go = (way: 1 | -1) => {
    const row = document.getElementById(strip);
    const [one, two] = row?.children ?? [];
    if (!row || !one || !two) return;
    const each = Math.abs(two.getBoundingClientRect().left - one.getBoundingClientRect().left);
    const side = document.documentElement.dir === "rtl" ? -1 : 1;
    row.scrollBy({ left: way * side * each * Math.max(1, Math.floor(row.clientWidth / each) - 1), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };
  return (
    <div className="strip-buttons">
      <button type="button" aria-label="Previous posters" disabled={at.first} onClick={() => go(-1)}>
        <ArrowLeft size={26} strokeWidth={2.5} aria-hidden />
      </button>
      <button type="button" aria-label="Next posters" disabled={at.last} onClick={() => go(1)}>
        <ArrowRight size={26} strokeWidth={2.5} aria-hidden />
      </button>
    </div>
  );
}
