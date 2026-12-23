"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { t } from "@/i18n";
import { fitText } from "@/print/fit";
import { useLocale } from "@/use-locale";

/**
 * Sets words as large as their place allows, in every language. The place is the style
 * sheet's business: the width of the column, `max-height`, and `--lines` for the most
 * lines there may be. It also has a size that is right for English, so nothing jumps
 * while the page wakes up.
 */
export function Fitted({ words, children }: { /** The English text. */ words: string; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  const lang = useLocale();
  useEffect(() => {
    const element = box.current;
    const pen = document.createElement("canvas").getContext("2d");
    if (!element || !pen) return;
    let width = 0;
    const fit = (force = false) => {
      const room = element.clientWidth;
      if (!room || (!force && Math.abs(room - width) < 1)) return;
      width = room;
      const style = getComputedStyle(element);
      const em = 200;
      pen.font = `${style.fontWeight} ${em}px ${style.fontFamily}`;
      // The space between letters may come from the headline around it and stay the same at every size. Its share is
      // then another one at the new size, so the size is worked out again until it stays.
      for (let round = 0; round < 4; round++) {
        const size = Number.parseFloat(style.fontSize) || 16;
        const tight = (Number.parseFloat(style.letterSpacing) || 0) / size;
        const apart = (Number.parseFloat(style.wordSpacing) || 0) / size;
        const place = {
          width: room,
          height: Number.parseFloat(style.maxHeight) || Number.POSITIVE_INFINITY,
          lines: Number.parseInt(style.getPropertyValue("--lines"), 10) || 1,
          leading: (Number.parseFloat(style.lineHeight) || size) / size,
        };
        const fitted = fitText(t(words), place, (line) => pen.measureText(line).width / em + tight * line.length + apart * (line.split(" ").length - 1));
        // A hair smaller than it could be: measuring and setting round differently.
        const next = Math.floor(fitted.size * 0.985 * 10) / 10;
        if (!next) return;
        element.style.fontSize = `${next}px`;
        if (Math.abs(next - size) < 0.2) return;
      }
    };
    fit(true);
    void document.fonts.ready.then(() => fit(true));
    const watcher = new ResizeObserver(() => fit());
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [words, lang]);
  return (
    <span ref={box} className="fitted">
      {children}
    </span>
  );
}
