import type {
  CornerDotType,
  CornerSquareType,
  DotType,
  ErrorCorrectionLevel,
  Gradient,
  Options,
} from "qr-code-styling";
import qrcode from "qrcode-generator";

export type { CornerDotType, CornerSquareType, DotType, ErrorCorrectionLevel };

export type FillMode = "solid" | "linear" | "radial";

export interface Fill {
  mode: FillMode;
  color: string;
  color2: string;
  /** Degrees, for linear gradients. */
  rotation: number;
}

export interface QRDesign {
  dotsType: DotType;
  dotsFill: Fill;
  /** When true, finder patterns ("eyes") reuse the dot fill. */
  cornersMatchDots: boolean;
  cornersSquareType: CornerSquareType;
  cornersSquareColor: string;
  cornersDotType: CornerDotType;
  cornersDotColor: string;
  background: Fill;
  transparentBackground: boolean;
  /** Quiet zone width in QR modules (spec recommends 4). */
  quietZone: number;
  errorCorrection: ErrorCorrectionLevel;
  /** Logo as a data URL (downscaled on upload). */
  logo: string | null;
  /** Fraction of the code covered by the logo (0.1 – 0.5). */
  logoSize: number;
  /** Clear space around the logo, in modules. */
  logoMargin: number;
  hideBackgroundDots: boolean;
  /** Export size in pixels (square). */
  size: number;
}

export const DEFAULT_DESIGN: QRDesign = {
  dotsType: "square",
  dotsFill: { mode: "solid", color: "#0f172a", color2: "#6366f1", rotation: 45 },
  cornersMatchDots: true,
  cornersSquareType: "square",
  cornersSquareColor: "#0f172a",
  cornersDotType: "square",
  cornersDotColor: "#0f172a",
  background: { mode: "solid", color: "#ffffff", color2: "#e0e7ff", rotation: 0 },
  transparentBackground: false,
  quietZone: 4,
  errorCorrection: "M",
  logo: null,
  logoSize: 0.3,
  logoMargin: 1,
  hideBackgroundDots: true,
  size: 1024,
};

export const DOT_TYPES: { value: DotType; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "rounded", label: "Rounded" },
  { value: "extra-rounded", label: "Extra rounded" },
  { value: "dots", label: "Dots" },
  { value: "classy", label: "Classy" },
  { value: "classy-rounded", label: "Classy rounded" },
];

export const CORNER_SQUARE_TYPES: { value: CornerSquareType; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "extra-rounded", label: "Rounded" },
  { value: "dot", label: "Circle" },
  { value: "rounded", label: "Soft" },
  { value: "classy", label: "Classy" },
  { value: "dots", label: "Dotted" },
];

export const CORNER_DOT_TYPES: { value: CornerDotType; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "dot", label: "Circle" },
  { value: "rounded", label: "Rounded" },
  { value: "extra-rounded", label: "Soft" },
  { value: "classy", label: "Classy" },
  { value: "dots", label: "Dotted" },
];

export const ECC_LEVELS: { value: ErrorCorrectionLevel; label: string; recovery: number }[] = [
  { value: "L", label: "Low", recovery: 0.07 },
  { value: "M", label: "Medium", recovery: 0.15 },
  { value: "Q", label: "Quartile", recovery: 0.25 },
  { value: "H", label: "High", recovery: 0.3 },
];

export const SIZE_PRESETS = [256, 512, 1024, 2048, 4096];
export const MIN_SIZE = 128;
export const MAX_SIZE = 4096;

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

export interface DesignTemplate {
  id: string;
  name: string;
  tags: string[];
  design: Partial<QRDesign>;
}

const solid = (color: string): Fill => ({ mode: "solid", color, color2: color, rotation: 0 });
const linear = (color: string, color2: string, rotation = 45): Fill => ({
  mode: "linear",
  color,
  color2,
  rotation,
});
const radial = (color: string, color2: string): Fill => ({ mode: "radial", color, color2, rotation: 0 });

export const TEMPLATES: DesignTemplate[] = [
  {
    id: "classic",
    name: "Classic",
    tags: ["Print-safe"],
    design: {
      dotsType: "square",
      dotsFill: solid("#000000"),
      cornersMatchDots: true,
      cornersSquareType: "square",
      cornersDotType: "square",
      background: solid("#ffffff"),
    },
  },
  {
    id: "soft-ink",
    name: "Soft Ink",
    tags: ["Minimal"],
    design: {
      dotsType: "rounded",
      dotsFill: solid("#1e293b"),
      cornersMatchDots: true,
      cornersSquareType: "extra-rounded",
      cornersDotType: "dot",
      background: solid("#ffffff"),
    },
  },
  {
    id: "indigo-dream",
    name: "Indigo Dream",
    tags: ["Gradient"],
    design: {
      dotsType: "extra-rounded",
      dotsFill: linear("#4338ca", "#9333ea", 45),
      cornersMatchDots: true,
      cornersSquareType: "extra-rounded",
      cornersDotType: "dot",
      background: solid("#ffffff"),
    },
  },
  {
    id: "ocean",
    name: "Ocean",
    tags: ["Gradient"],
    design: {
      dotsType: "dots",
      dotsFill: linear("#0e7490", "#1d4ed8", 90),
      cornersMatchDots: false,
      cornersSquareType: "extra-rounded",
      cornersSquareColor: "#0c4a6e",
      cornersDotType: "dot",
      cornersDotColor: "#0369a1",
      background: solid("#f0f9ff"),
    },
  },
  {
    id: "sunset",
    name: "Sunset",
    tags: ["Gradient", "Bold"],
    design: {
      dotsType: "classy-rounded",
      dotsFill: linear("#be123c", "#c2410c", 135),
      cornersMatchDots: false,
      cornersSquareType: "extra-rounded",
      cornersSquareColor: "#9f1239",
      cornersDotType: "dot",
      cornersDotColor: "#c2410c",
      background: solid("#fff7ed"),
    },
  },
  {
    id: "forest",
    name: "Forest",
    tags: ["Natural"],
    design: {
      dotsType: "rounded",
      dotsFill: solid("#14532d"),
      cornersMatchDots: false,
      cornersSquareType: "extra-rounded",
      cornersSquareColor: "#166534",
      cornersDotType: "dot",
      cornersDotColor: "#15803d",
      background: solid("#f0fdf4"),
    },
  },
  {
    id: "midnight",
    name: "Midnight",
    tags: ["Dark"],
    design: {
      dotsType: "rounded",
      dotsFill: solid("#0b1020"),
      cornersMatchDots: false,
      cornersSquareType: "extra-rounded",
      cornersSquareColor: "#312e81",
      cornersDotType: "dot",
      cornersDotColor: "#4f46e5",
      background: linear("#e0e7ff", "#f5f3ff", 135),
    },
  },
  {
    id: "royal",
    name: "Royal",
    tags: ["Elegant"],
    design: {
      dotsType: "classy",
      dotsFill: radial("#3b0764", "#6b21a8"),
      cornersMatchDots: false,
      cornersSquareType: "square",
      cornersSquareColor: "#a16207",
      cornersDotType: "square",
      cornersDotColor: "#3b0764",
      background: solid("#fefce8"),
    },
  },
  {
    id: "candy",
    name: "Candy",
    tags: ["Playful"],
    design: {
      dotsType: "dots",
      dotsFill: linear("#db2777", "#7c3aed", 45),
      cornersMatchDots: false,
      cornersSquareType: "dot",
      cornersSquareColor: "#be185d",
      cornersDotType: "dot",
      cornersDotColor: "#6d28d9",
      background: solid("#fdf2f8"),
    },
  },
  {
    id: "corporate",
    name: "Corporate",
    tags: ["Business"],
    design: {
      dotsType: "square",
      dotsFill: solid("#1e3a8a"),
      cornersMatchDots: false,
      cornersSquareType: "square",
      cornersSquareColor: "#1e40af",
      cornersDotType: "square",
      cornersDotColor: "#2563eb",
      background: solid("#ffffff"),
    },
  },
  {
    id: "emerald-mint",
    name: "Emerald Mint",
    tags: ["Gradient"],
    design: {
      dotsType: "extra-rounded",
      dotsFill: radial("#047857", "#065f46"),
      cornersMatchDots: false,
      cornersSquareType: "extra-rounded",
      cornersSquareColor: "#064e3b",
      cornersDotType: "dot",
      cornersDotColor: "#059669",
      background: linear("#ecfdf5", "#d1fae5", 90),
    },
  },
  {
    id: "noir",
    name: "Noir",
    tags: ["Inverted"],
    design: {
      dotsType: "rounded",
      dotsFill: solid("#fafafa"),
      cornersMatchDots: true,
      cornersSquareType: "extra-rounded",
      cornersDotType: "dot",
      background: solid("#0a0a0a"),
    },
  },
];

export function applyTemplate(base: QRDesign, t: DesignTemplate): QRDesign {
  // Templates restyle the code but keep the user's logo, size and quiet zone.
  return {
    ...base,
    ...t.design,
    transparentBackground: t.design.transparentBackground ?? false,
  };
}

/* ------------------------------------------------------------------ */
/* Encoding helpers                                                    */
/* ------------------------------------------------------------------ */

/**
 * qr-code-styling feeds strings through a Latin-1 byte converter, which
 * corrupts anything outside ASCII. Converting to a UTF-8 "byte string"
 * first produces the correct bytes for every language and emoji.
 */
export function toUtf8ByteString(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

function detectMode(data: string): "Numeric" | "Alphanumeric" | "Byte" {
  if (/^[0-9]*$/.test(data)) return "Numeric";
  if (/^[0-9A-Z $%*+\-./:]*$/.test(data)) return "Alphanumeric";
  return "Byte";
}

export interface MatrixInfo {
  moduleCount: number;
  version: number;
}

/** Computes the QR matrix size; throws when the content is too long. */
export function getMatrixInfo(payload: string, ecc: ErrorCorrectionLevel): MatrixInfo {
  const data = toUtf8ByteString(payload);
  const qr = qrcode(0, ecc);
  qr.addData(data, detectMode(data));
  qr.make();
  const moduleCount = qr.getModuleCount();
  return { moduleCount, version: (moduleCount - 17) / 4 };
}

export function safeMatrixInfo(payload: string, ecc: ErrorCorrectionLevel): MatrixInfo | null {
  try {
    return getMatrixInfo(payload, ecc);
  } catch {
    return null;
  }
}

function toGradient(fill: Fill): Gradient | undefined {
  if (fill.mode === "solid") return undefined;
  return {
    type: fill.mode,
    rotation: (fill.rotation * Math.PI) / 180,
    colorStops: [
      { offset: 0, color: fill.color },
      { offset: 1, color: fill.color2 },
    ],
  };
}

export interface BuildOptionsArgs {
  payload: string;
  design: QRDesign;
  moduleCount: number;
  size: number;
  type: "svg" | "canvas";
  /** Force an opaque background (JPEG has no alpha channel). */
  forceOpaque?: boolean;
}

export function buildStylingOptions({
  payload,
  design: d,
  moduleCount,
  size,
  type,
  forceOpaque,
}: BuildOptionsArgs): Partial<Options> {
  // Quiet zone is configured in modules so it scales with any export size.
  const marginPx = Math.round((size * d.quietZone) / (moduleCount + 2 * d.quietZone));
  const modulePx = (size - 2 * marginPx) / moduleCount;
  const transparent = d.transparentBackground && !forceOpaque;

  const dotsGradient = toGradient(d.dotsFill);
  const cornerSquare = d.cornersMatchDots
    ? { color: d.dotsFill.color, gradient: dotsGradient }
    : { color: d.cornersSquareColor, gradient: undefined };
  const cornerDot = d.cornersMatchDots
    ? { color: d.dotsFill.color, gradient: dotsGradient }
    : { color: d.cornersDotColor, gradient: undefined };

  return {
    type,
    width: size,
    height: size,
    margin: marginPx,
    data: toUtf8ByteString(payload),
    image: d.logo ?? undefined,
    qrOptions: { typeNumber: 0, errorCorrectionLevel: d.errorCorrection },
    imageOptions: {
      hideBackgroundDots: d.hideBackgroundDots,
      imageSize: d.logoSize,
      margin: Math.round(d.logoMargin * modulePx),
      crossOrigin: "anonymous",
      saveAsBlob: true,
    },
    dotsOptions: {
      type: d.dotsType,
      color: d.dotsFill.color,
      gradient: dotsGradient,
      roundSize: true,
    },
    cornersSquareOptions: { type: d.cornersSquareType, ...cornerSquare },
    cornersDotOptions: { type: d.cornersDotType, ...cornerDot },
    backgroundOptions: transparent
      ? { color: "rgba(0,0,0,0)" }
      : {
          color: d.background.color,
          gradient: forceOpaque && d.transparentBackground ? undefined : toGradient(d.background),
          ...(forceOpaque && d.transparentBackground ? { color: "#ffffff" } : {}),
        },
  };
}
