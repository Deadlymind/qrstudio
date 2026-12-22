"use client";
import { newCanvas } from "@/draw/canvas";
import { place } from "@/qr/outline";
import { contours } from "./contours";
import type { Letters, Setter } from "./pieces";

/** Pixels per font size while tracing: fine enough for a word as wide as an A3 sheet. */
const em = 180;
const known = new Map<string, Letters>();

let family = "";
const familyName = () => (family ||= getComputedStyle(document.documentElement).getPropertyValue("--font-rubik").trim() || "sans-serif");

/** Waits until the letters of these words can be drawn in the right typeface. */
export async function prepareLetters(words: readonly string[]): Promise<void> {
  const text = words.join(" ") || "a";
  await Promise.all([500, 900].map((weight) => document.fonts.load(`${weight} ${em}px ${familyName()}`, text))).catch(() => undefined);
}

/** Traces a line of text. The browser shapes it, so joined and stacked scripts come out right. */
export const setLetters: Setter = (text, weight) => {
  const key = `${weight}:${text}`;
  const hit = known.get(key);
  if (hit) return hit;
  const probe = newCanvas(1, 1).pen;
  const style = `${weight} ${em}px ${familyName()}`;
  const tight = weight === 900 ? `${-0.025 * em}px` : "0px";
  probe.font = style;
  probe.letterSpacing = tight;
  const size = probe.measureText(text);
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
  const made: Letters = { outline: place(contours(cover, canvas.width, canvas.height), -left / em, -up / em, 1 / em), width: size.width / em };
  known.set(key, made);
  if (known.size > 400) known.delete(known.keys().next().value as string);
  return made;
};
