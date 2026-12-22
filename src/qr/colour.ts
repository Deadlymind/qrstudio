import type { Fill, QRDesign } from "./design";
import { gradientLine, marks } from "./scene";

/** Red, green and blue of a hex colour, 0 to 255; black when it is none. */
export function parseHex(hex: string): [number, number, number] {
  const found = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!found) return [0, 0, 0];
  const digits = found[1].length === 3 ? [...found[1]].map((digit) => digit + digit).join("") : found[1];
  return [0, 2, 4].map((at) => Number.parseInt(digits.slice(at, at + 2), 16)) as [number, number, number];
}
export const isHex = (value: string): boolean => /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
/** The six digits a colour field wants. */
export const fullHex = (value: string): string => `#${parseHex(value).map((part) => part.toString(16).padStart(2, "0")).join("")}`;

/** Relative luminance after WCAG: 0 is black, 1 is white. */
function luminance(colour: readonly number[]): number {
  const [r, g, b] = colour.map((value) => {
    const share = value / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

export const shade = (hex: string): number => luminance(parseHex(hex));
export const contrast = (a: string, b: string): number => ratio(shade(a), shade(b));

/** The colour of a fill at a place of a scene that is `size` wide. */
export function colourAt(fill: Fill, size: number): (x: number, y: number, out: number[]) => void {
  const a = parseHex(fill.color);
  if (fill.mode === "solid") {
    return (_x, _y, out) => {
      [out[0], out[1], out[2]] = a;
    };
  }
  const b = parseHex(fill.color2);
  const mix = (share: number, out: number[]) => {
    const part = Math.min(1, Math.max(0, share));
    for (let at = 0; at < 3; at += 1) out[at] = a[at] + (b[at] - a[at]) * part;
  };
  if (fill.mode === "radial") return (x, y, out) => mix(Math.hypot(x - size / 2, y - size / 2) / (size / 2), out);
  const { x1, y1, x2, y2 } = gradientLine(fill.rotation, size);
  const length = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  return (x, y, out) => mix(((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / length, out);
}

type Side = "darker" | "lighter" | "both";
/**
 * How the pattern stands out from the ground right beside it: the weakest contrast, and whether it is
 * darker or lighter. Gradients are followed over the whole code, because a blend can pass through the
 * colour of the ground: then one part of the pattern is darker, another lighter, and no reader finds it.
 * A see-through code is judged on white, the surface it most often lands on.
 */
export function standsOut(design: QRDesign, modules = 25): { contrast: number; side: Side } {
  const quiet = design.quietZone;
  const size = modules + quiet * 2;
  const under = colourAt(design.transparentBackground ? { ...design.background, mode: "solid", color: "#ffffff" } : design.background, size);
  const [front, back] = [[0, 0, 0], [0, 0, 0]];
  const seen = { darker: false, lighter: false, contrast: Infinity };
  const look = (fill: Fill, left: number, top: number, side: number, steps: number) => {
    const over = colourAt(fill, size);
    for (let at = 0; at < steps * steps; at += 1) {
      const x = quiet + left + (side * (at % steps)) / (steps - 1);
      const y = quiet + top + (side * Math.floor(at / steps)) / (steps - 1);
      over(x, y, front);
      under(x, y, back);
      const [pattern, ground] = [luminance(front), luminance(back)];
      if (pattern < ground) seen.darker = true;
      if (pattern > ground) seen.lighter = true;
      seen.contrast = Math.min(seen.contrast, ratio(pattern, ground));
    }
  };
  look(design.dotsFill, 0, 0, modules, 33);
  if (!design.cornersMatchDots) {
    for (const [x, y] of marks(modules)) {
      look({ ...design.dotsFill, mode: "solid", color: design.cornersSquareColor }, x, y, 7, 8);
      look({ ...design.dotsFill, mode: "solid", color: design.cornersDotColor }, x + 2, y + 2, 3, 4);
    }
  }
  return { contrast: seen.contrast, side: seen.lighter ? (seen.darker ? "both" : "lighter") : "darker" };
}
