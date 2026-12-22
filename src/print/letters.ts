"use client";
import { newCanvas } from "@/draw/canvas";
import { place, type Outline } from "@/qr/outline";
import { contours } from "./contours";
import type { Letters, Setter } from "./pieces";

let family = "";
const familyName = () => (family ||= getComputedStyle(document.documentElement).getPropertyValue("--font-rubik").trim() || "sans-serif");

/** Waits until the letters of these words can be drawn in the right typeface. */
export async function prepareLetters(words: readonly string[]): Promise<void> {
  const text = words.join(" ") || "a";
  await Promise.all([500, 900].map((weight) => document.fonts.load(`${weight} 100px ${familyName()}`, text))).catch(() => undefined);
}

/** Draws a line of text large and follows the edges of what is there. */
function trace(text: string, em: number, style: string, tight: string, size: TextMetrics): Outline {
  const left = Math.ceil(Math.max(0, size.actualBoundingBoxLeft)) + 4;
  const up = Math.ceil(size.actualBoundingBoxAscent) + 4;
  const { canvas, pen } = newCanvas(left + Math.ceil(Math.max(size.width, size.actualBoundingBoxRight)) + 8, up + Math.ceil(Math.max(0, size.actualBoundingBoxDescent)) + 8);
  pen.font = style;
  pen.letterSpacing = tight;
  pen.textBaseline = "alphabetic";
  pen.fillText(text, left, up);
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const cover = new Float32Array(canvas.width * canvas.height);
  for (let at = 0; at < cover.length; at += 1) cover[at] = data[at * 4 + 3] / 255;
  return place(contours(cover, canvas.width, canvas.height), -left / em, -up / em, 1 / em);
}

let probe: CanvasRenderingContext2D | undefined;

/**
 * Sets lines of text. The browser shapes them, so joined and stacked scripts come out
 * right. Line breaks are tried out with the widths alone; only the lines that stay are
 * traced. `em` is how many pixels the font size has while that happens.
 */
const setterAt = (em: number): Setter => {
  const known = new Map<string, Letters>();
  return (text, weight) => {
    const key = `${weight}:${text}`;
    const hit = known.get(key);
    if (hit) return hit;
    const style = `${weight} ${em}px ${familyName()}`;
    const tight = weight === 900 ? `${-0.025 * em}px` : "0px";
    probe ??= newCanvas(1, 1).pen;
    probe.font = style;
    probe.letterSpacing = tight;
    const size = probe.measureText(text);
    let outline: Outline | undefined;
    const made: Letters = {
      width: size.width / em,
      get outline() {
        outline ??= trace(text, em, style, tight, size);
        return outline;
      },
    };
    known.set(key, made);
    if (known.size > 400) known.delete(known.keys().next().value as string);
    return made;
  };
};

/** Fine enough for a word as wide as an A3 sheet. */
export const setLetters = setterAt(180);
/** For the names of a few thousand stickers, which are a few millimetres high. */
export const setSmallLetters = setterAt(80);
