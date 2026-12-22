import type { Level } from "./encode";
import type { ModuleShape } from "./outline";

/** What a code looks like. Everything here is saved, so names and meanings must stay. */

export type FillMode = "solid" | "linear" | "radial";
export type Fill = {
  mode: FillMode;
  color: string;
  color2: string;
  /** Degrees, for linear gradients: 0 runs to the right, 90 downwards. */
  rotation: number;
};

export type FrameShape = "square" | "extra-rounded" | "dot" | "rounded" | "classy" | "dots";
type CentreShape = FrameShape;

export type QRDesign = {
  dotsType: ModuleShape;
  dotsFill: Fill;
  /** The corners take the fill of the pattern. */
  cornersMatchDots: boolean;
  cornersSquareType: FrameShape;
  cornersSquareColor: string;
  cornersDotType: CentreShape;
  cornersDotColor: string;
  background: Fill;
  transparentBackground: boolean;
  /** Empty border around the code, in modules. The standard asks for 4. */
  quietZone: number;
  errorCorrection: Level;
  /** The logo as a data address, scaled down when it was added. */
  logo: string | null;
  /** Width divided by height of the logo. */
  logoShape: number;
  /** How much of the code's repair reserve the logo may use, 0.1 to 0.5. */
  logoSize: number;
  /** Clear space around the logo, in modules. */
  logoMargin: number;
  hideBackgroundDots: boolean;
  /** Side of an exported picture in pixels. */
  size: number;
};

export const DEFAULT_DESIGN: QRDesign = {
  dotsType: "square",
  dotsFill: { mode: "solid", color: "#000000", color2: "#7a5c00", rotation: 45 },
  cornersMatchDots: true,
  cornersSquareType: "square",
  cornersSquareColor: "#000000",
  cornersDotType: "square",
  cornersDotColor: "#000000",
  background: { mode: "solid", color: "#ffffff", color2: "#fff1c2", rotation: 0 },
  transparentBackground: false,
  quietZone: 4,
  errorCorrection: "M",
  logo: null,
  logoShape: 1,
  logoSize: 0.3,
  logoMargin: 1,
  hideBackgroundDots: true,
  size: 1024,
};

export const DOT_TYPES: readonly { value: ModuleShape; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "rounded", label: "Rounded" },
  { value: "extra-rounded", label: "Extra rounded" },
  { value: "dots", label: "Dots" },
  { value: "classy", label: "Classy" },
  { value: "classy-rounded", label: "Classy rounded" },
  { value: "bars", label: "Bars" },
  { value: "liquid", label: "Liquid" },
];

export const CORNER_SQUARE_TYPES: readonly { value: FrameShape; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "extra-rounded", label: "Rounded" },
  { value: "dot", label: "Circle" },
  { value: "rounded", label: "Soft" },
  { value: "classy", label: "Classy" },
  { value: "dots", label: "Dotted" },
];

export const CORNER_DOT_TYPES: readonly { value: CentreShape; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "dot", label: "Circle" },
  { value: "rounded", label: "Rounded" },
  { value: "extra-rounded", label: "Soft" },
  { value: "classy", label: "Classy" },
  { value: "dots", label: "Dotted" },
];

export const ECC_LEVELS: readonly { value: Level; label: string; recovery: number }[] = [
  { value: "L", label: "Low", recovery: 0.07 },
  { value: "M", label: "Medium", recovery: 0.15 },
  { value: "Q", label: "Quartile", recovery: 0.25 },
  { value: "H", label: "High", recovery: 0.3 },
];
export const recoveryOf = (level: Level): number => ECC_LEVELS.find((entry) => entry.value === level)?.recovery ?? 0.15;

export const SIZE_PRESETS = [256, 512, 1024, 2048, 4096] as const;
export const MIN_SIZE = 128;
export const MAX_SIZE = 4096;

/* ------------------------------- templates ------------------------------ */

type Template = { id: string; name: string; design: Partial<QRDesign> };

export const solid = (color: string): Fill => ({ mode: "solid", color, color2: color, rotation: 0 });
const linear = (color: string, color2: string, rotation = 45): Fill => ({ mode: "linear", color, color2, rotation });
const radial = (color: string, color2: string): Fill => ({ mode: "radial", color, color2, rotation: 0 });

export const TEMPLATES: readonly Template[] = [
  { id: "classic", name: "Classic", design: { dotsType: "square", dotsFill: solid("#000000"), cornersMatchDots: true, cornersSquareType: "square", cornersDotType: "square", background: solid("#ffffff") } },
  { id: "soft-ink", name: "Soft Ink", design: { dotsType: "rounded", dotsFill: solid("#1e293b"), cornersMatchDots: true, cornersSquareType: "extra-rounded", cornersDotType: "dot", background: solid("#ffffff") } },
  { id: "corporate", name: "Corporate", design: { dotsType: "square", dotsFill: solid("#1e3a8a"), cornersMatchDots: false, cornersSquareType: "square", cornersSquareColor: "#1e40af", cornersDotType: "square", cornersDotColor: "#2563eb", background: solid("#ffffff") } },
  { id: "ocean", name: "Ocean", design: { dotsType: "dots", dotsFill: linear("#0e7490", "#1d4ed8", 90), cornersMatchDots: false, cornersSquareType: "extra-rounded", cornersSquareColor: "#0c4a6e", cornersDotType: "dot", cornersDotColor: "#0369a1", background: solid("#f0f9ff") } },
  { id: "sunset", name: "Sunset", design: { dotsType: "classy-rounded", dotsFill: linear("#be123c", "#c2410c", 135), cornersMatchDots: false, cornersSquareType: "extra-rounded", cornersSquareColor: "#9f1239", cornersDotType: "dot", cornersDotColor: "#c2410c", background: solid("#fff7ed") } },
  { id: "forest", name: "Forest", design: { dotsType: "rounded", dotsFill: solid("#14532d"), cornersMatchDots: false, cornersSquareType: "extra-rounded", cornersSquareColor: "#166534", cornersDotType: "dot", cornersDotColor: "#15803d", background: solid("#f0fdf4") } },
  { id: "indigo-dream", name: "Indigo Dream", design: { dotsType: "extra-rounded", dotsFill: linear("#4338ca", "#9333ea", 45), cornersMatchDots: true, cornersSquareType: "extra-rounded", cornersDotType: "dot", background: solid("#ffffff") } },
  { id: "midnight", name: "Midnight", design: { dotsType: "rounded", dotsFill: solid("#0b1020"), cornersMatchDots: false, cornersSquareType: "extra-rounded", cornersSquareColor: "#312e81", cornersDotType: "dot", cornersDotColor: "#4f46e5", background: linear("#e0e7ff", "#f5f3ff", 135) } },
  { id: "royal", name: "Royal", design: { dotsType: "classy", dotsFill: radial("#3b0764", "#6b21a8"), cornersMatchDots: false, cornersSquareType: "square", cornersSquareColor: "#a16207", cornersDotType: "square", cornersDotColor: "#3b0764", background: solid("#fefce8") } },
  { id: "candy", name: "Candy", design: { dotsType: "dots", dotsFill: linear("#db2777", "#7c3aed", 45), cornersMatchDots: false, cornersSquareType: "dot", cornersSquareColor: "#be185d", cornersDotType: "dot", cornersDotColor: "#6d28d9", background: solid("#fdf2f8") } },
  { id: "emerald-mint", name: "Emerald Mint", design: { dotsType: "extra-rounded", dotsFill: radial("#047857", "#065f46"), cornersMatchDots: false, cornersSquareType: "extra-rounded", cornersSquareColor: "#064e3b", cornersDotType: "dot", cornersDotColor: "#047857", background: linear("#ecfdf5", "#d1fae5", 90) } },
  { id: "noir", name: "Noir", design: { dotsType: "rounded", dotsFill: solid("#fafafa"), cornersMatchDots: true, cornersSquareType: "extra-rounded", cornersDotType: "dot", background: solid("#0a0a0a") } },
];

/** A template changes the look and leaves the logo, the size and the quiet zone alone. */
export const applyTemplate = (base: QRDesign, template: Template): QRDesign => ({ ...base, ...template.design, transparentBackground: false });

/** What can be seen of a value: a solid fill has a second colour too, but nobody sees it. */
const visible = (value: QRDesign[keyof QRDesign] | undefined): string =>
  value && typeof value === "object" ? (value.mode === "solid" ? value.color : [value.mode, value.color, value.color2, value.mode === "linear" ? value.rotation : ""].join()) : String(value);

export const isTemplate = (design: QRDesign, template: Template): boolean =>
  !design.transparentBackground && (Object.keys(template.design) as (keyof QRDesign)[]).every((key) => visible(design[key]) === visible(template.design[key]));

/** Pairs of pattern and ground that read well. */
export const PALETTES: readonly { name: string; color: string; ground: string }[] = [
  { name: "Black on white", color: "#000000", ground: "#ffffff" },
  { name: "Graphite", color: "#3f3f46", ground: "#fafafa" },
  { name: "Navy", color: "#1e3a8a", ground: "#ffffff" },
  { name: "Indigo", color: "#4338ca", ground: "#eef2ff" },
  { name: "Teal", color: "#0f766e", ground: "#f0fdfa" },
  { name: "Green", color: "#166534", ground: "#f0fdf4" },
  { name: "Orange", color: "#c2410c", ground: "#fff7ed" },
  { name: "Rose", color: "#be123c", ground: "#fff1f2" },
  { name: "Purple", color: "#7e22ce", ground: "#faf5ff" },
];

/* ----------------------------- saved designs ---------------------------- */

const hex = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" ? (value as Record<string, unknown>) : {});
const oneOf = <T extends string>(value: unknown, list: readonly T[], fallback: T): T => (list.includes(value as T) ? (value as T) : fallback);
const within = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const flag = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);
const colour = (value: unknown, fallback: string): string => (typeof value === "string" && hex.test(value) ? value : fallback);

const readFill = (value: unknown, fallback: Fill): Fill => {
  const from = record(value);
  return {
    mode: oneOf(from.mode, ["solid", "linear", "radial"], fallback.mode),
    color: colour(from.color, fallback.color),
    color2: colour(from.color2, fallback.color2),
    rotation: within(from.rotation, -360, 360, fallback.rotation),
  };
};

/** Width by height of a PNG, which its first 24 bytes hold; null for everything else. */
function pngShape(address: string): number | null {
  const start = "data:image/png;base64,iVBORw0KGgo";
  if (!address.startsWith(start)) return null;
  const from = address.indexOf(",") + 1;
  try {
    const head = Uint8Array.from(atob(address.slice(from, from + 32)), (sign) => sign.charCodeAt(0));
    const sides = new DataView(head.buffer);
    const [width, height] = [sides.getUint32(16), sides.getUint32(20)];
    return width && height ? width / height : null;
  } catch {
    return null;
  }
}

/** Makes a complete, safe design out of whatever a browser had stored. */
export function readDesign(value: unknown): QRDesign {
  const from = record(value);
  const base = DEFAULT_DESIGN;
  const logo = typeof from.logo === "string" && from.logo.startsWith("data:image/") ? from.logo : null;
  return {
    dotsType: oneOf(from.dotsType, DOT_TYPES.map((entry) => entry.value), base.dotsType),
    dotsFill: readFill(from.dotsFill, base.dotsFill),
    cornersMatchDots: flag(from.cornersMatchDots, base.cornersMatchDots),
    cornersSquareType: oneOf(from.cornersSquareType, CORNER_SQUARE_TYPES.map((entry) => entry.value), base.cornersSquareType),
    cornersSquareColor: colour(from.cornersSquareColor, base.cornersSquareColor),
    cornersDotType: oneOf(from.cornersDotType, CORNER_DOT_TYPES.map((entry) => entry.value), base.cornersDotType),
    cornersDotColor: colour(from.cornersDotColor, base.cornersDotColor),
    background: readFill(from.background, base.background),
    transparentBackground: flag(from.transparentBackground, base.transparentBackground),
    quietZone: Math.round(within(from.quietZone, 0, 10, base.quietZone)),
    errorCorrection: oneOf(from.errorCorrection, ["L", "M", "Q", "H"], base.errorCorrection),
    logo,
    // The first version of this app noted no shape and drew every logo square. The picture itself knows better.
    logoShape: within(logo && pngShape(logo), 0.05, 20, within(from.logoShape, 0.05, 20, base.logoShape)),
    logoSize: within(from.logoSize, 0.1, 0.5, base.logoSize),
    logoMargin: Math.round(within(from.logoMargin, 0, 4, base.logoMargin)),
    hideBackgroundDots: flag(from.hideBackgroundDots, base.hideBackgroundDots),
    size: Math.round(within(from.size, MIN_SIZE, MAX_SIZE, base.size)),
  };
}
