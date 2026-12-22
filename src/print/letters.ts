"use client";
import { newCanvas } from "@/draw/canvas";
import { place, type Outline } from "@/qr/outline";
import { contours } from "./contours";
import type { Letters, Setter } from "./pieces";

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
const known = new Map<string, Letters>();

/**
 * Sets lines of text. The browser shapes them, so joined and stacked scripts come out
 * right. Line breaks are tried out with the widths alone; only the lines that stay are
 * traced. `em` is how many pixels the font size has while that happens.
 */
const setterAt =
  (face: string, em: number): Setter =>
  (text, weight) => {
    const style = `${weight} ${em}px ${face}`;
    const key = `${style}:${text}`;
    const hit = known.get(key);
    if (hit) return hit;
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
    if (known.size > 600) known.delete(known.keys().next().value as string);
    return made;
  };

/**
 * The typeface of the page. It lacks the double accents of Vietnamese, and one face that
 * has them all looks better than two within a word.
 */
const faceFor = (text: string): string =>
  /[\u1ea0-\u1ef9]/.test(text) ? 'system-ui, "Segoe UI", Roboto, sans-serif' : getComputedStyle(document.documentElement).getPropertyValue("--font").trim() || "sans-serif";

/** "large" is fine enough for a word as wide as an A3 sheet, "small" for names of a few millimetres and for previews. */
const sizes = { large: 180, small: 80 } as const;

/** Gives a setter for these words as soon as their typeface has been loaded. */
export async function lettersFor(words: readonly string[], size: keyof typeof sizes): Promise<Setter> {
  const text = words.join(" ") || "a";
  const face = faceFor(text);
  await Promise.all([500, 900].map((weight) => document.fonts.load(`${weight} 100px ${face}`, text))).catch(() => undefined);
  return setterAt(face, sizes[size]);
}
