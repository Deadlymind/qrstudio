import { ECC_LEVELS, type MatrixInfo, type QRDesign } from "./design";

export type Severity = "error" | "warning" | "info";

export interface ScanIssue {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  /** Interpolate during display so an existing issue follows a language switch. */
  values?: Record<string, string | number>;
  /** Optional one-click fix. */
  fix?: { label: string; patch: Partial<QRDesign> };
}

/* --------------------------- colour maths --------------------------- */

export function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function relativeLuminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

function fillColors(fill: QRDesign["dotsFill"]): string[] {
  return fill.mode === "solid" ? [fill.color] : [fill.color, fill.color2];
}

export function foregroundColors(d: QRDesign): string[] {
  const colors = fillColors(d.dotsFill);
  if (!d.cornersMatchDots) colors.push(d.cornersSquareColor, d.cornersDotColor);
  return colors;
}

export function backgroundColors(d: QRDesign): string[] {
  // Transparent codes are judged against white, the most common surface.
  return d.transparentBackground ? ["#ffffff"] : fillColors(d.background);
}

/** Worst-case contrast between any foreground and any background colour. */
export function worstContrast(d: QRDesign): number {
  let worst = Infinity;
  for (const f of foregroundColors(d)) for (const b of backgroundColors(d)) worst = Math.min(worst, contrastRatio(f, b));
  return worst;
}

/* ---------------------------- analysis ------------------------------ */

export function analyzeDesign(d: QRDesign, matrix: MatrixInfo | null): ScanIssue[] {
  const issues: ScanIssue[] = [];

  // 1. Contrast
  const contrast = worstContrast(d);
  if (contrast < 2.5) {
    issues.push({
      id: "contrast-low",
      severity: "error",
      title: "Very low contrast",
      detail: "Contrast is {contrast}:1. Scanners need a clear difference between dots and background — aim for at least 4:1.",
      values: { contrast },
      fix: {
        label: "Use dark on white",
        patch: {
          dotsFill: { ...d.dotsFill, mode: "solid", color: "#000000" },
          cornersMatchDots: true,
          background: { ...d.background, mode: "solid", color: "#ffffff" },
          transparentBackground: false,
        },
      },
    });
  } else if (contrast < 4) {
    issues.push({
      id: "contrast-mid",
      severity: "warning",
      title: "Contrast could be stronger",
      detail: "Contrast is {contrast}:1. Older phones and dim lighting work best above 4:1.",
      values: { contrast },
    });
  }

  // 2. Inverted (light on dark)
  const fgL = Math.max(...foregroundColors(d).map(relativeLuminance));
  const bgL = Math.min(...backgroundColors(d).map(relativeLuminance));
  if (fgL > bgL) {
    issues.push({
      id: "inverted",
      severity: "warning",
      title: "Light code on dark background",
      detail: "Inverted QR codes work on modern iOS and Android cameras, but some older or third-party scanners can't read them.",
      fix: {
        label: "Swap colors",
        patch: {
          dotsFill: { ...d.dotsFill, mode: "solid", color: d.background.color },
          cornersMatchDots: true,
          background: { ...d.background, mode: "solid", color: d.dotsFill.color },
        },
      },
    });
  }

  // 3. Logo vs error-correction budget.
  // The renderer sizes the logo so it hides at most logoSize × recovery of
  // all modules, i.e. `logoSize` is the share of the recovery budget it uses.
  if (d.logo) {
    const recovery = ECC_LEVELS.find((e) => e.value === d.errorCorrection)?.recovery ?? 0.15;
    if (d.errorCorrection === "L" || d.errorCorrection === "M") {
      issues.push({
        id: "logo-ecc",
        severity: "warning",
        title: "Use error correction level H with a logo",
        detail: "At {level} the logo is drawn small (max ~{percent}% of the code) and leaves little spare redundancy. High allows a bigger logo and survives smudges and glare.",
        values: { level: d.errorCorrection, percent: Math.round(d.logoSize * recovery * 100) },
        fix: { label: "Use level H", patch: { errorCorrection: "H" } },
      });
    }
    if (d.logoSize > 0.4) {
      issues.push({
        id: "logo-large",
        severity: "warning",
        title: "A large logo can make scanning harder",
        detail: "The logo uses {percent}% of the code's error-correction budget, so scratches, creases or glare could make it unreadable. 40% or less is safer for print.",
        values: { percent: Math.round(d.logoSize * 100) },
        fix: { label: "Set to 35%", patch: { logoSize: 0.35 } },
      });
    }
  }

  // 4. Quiet zone
  if (d.quietZone < 2) {
    issues.push({
      id: "quiet-zone",
      severity: d.quietZone === 0 ? "error" : "warning",
      title: d.quietZone === 0 ? "No quiet zone" : "Narrow quiet zone",
      detail: "Scanners find codes by the empty border around them. The QR standard recommends 4 modules; 2 is the practical minimum.",
      fix: { label: "Set to 4", patch: { quietZone: 4 } },
    });
  }

  // 5. Transparent background
  if (d.transparentBackground) {
    issues.push({
      id: "transparent",
      severity: "info",
      title: "Transparent background",
      detail: "Place the code on a plain, light surface. Busy images or dark backgrounds behind it will break scanning.",
    });
  }

  // 6. Density and pixel size
  if (matrix) {
    if (matrix.version >= 15) {
      issues.push({
        id: "dense",
        severity: "warning",
        title: "Dense code",
        detail: "This content needs {modules}×{modules} modules. Shorten the content, lower error correction, or print the code at least 3 cm wide.",
        values: { modules: matrix.moduleCount },
      });
    }
    const modulePx = d.size / (matrix.moduleCount + 2 * d.quietZone);
    if (modulePx < 3) {
      issues.push({
        id: "small-export",
        severity: "warning",
        title: "Export size is small for this content",
        detail: "Each module would be only {pixels}px. Use a larger export size so it stays sharp when printed.",
        values: { pixels: modulePx },
        fix: { label: "Use 2048px", patch: { size: 2048 } },
      });
    }
    if (d.dotsType === "dots" && matrix.version >= 10) {
      issues.push({
        id: "dots-dense",
        severity: "info",
        title: "Dotted pattern on a dense code",
        detail: "Round dots leave gaps between modules. On dense codes, Rounded or Square scans faster.",
      });
    }
  }

  return issues;
}
