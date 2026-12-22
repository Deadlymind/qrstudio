import { encode, type Code } from "./encode";
import { standsOut } from "./colour";
import type { QRDesign } from "./design";
import { finest } from "./distance";
import { fairLogoSize, leavesReserve, roomForLogo } from "./scene";

/** What experience says about a design before any camera looks at it. */
export type Advice = {
  id: string;
  /** "stop" will not read for many people, "care" may not, "note" is good to know. */
  weight: "stop" | "care" | "note";
  title: string;
  detail: string;
  /** For the words in braces; filled in while showing, so that a change of language finds them. */
  values?: Record<string, number | { mm: number } | { atLeast: number }>;
  fix?: { label: string; patch: Partial<QRDesign> };
};

/** `code` holds `content`, and is printed `width` millimetres wide. */
export function adviseOn(design: QRDesign, content: string, code: Code | null, width: number): Advice[] {
  const list: Advice[] = [];
  const { contrast: exact, side } = standsOut(design, code?.size);
  // Rounded down: 3.96 is not yet the 4 that is asked for.
  const contrast = Math.floor(exact * 10) / 10;
  const darkOnWhite: Advice["fix"] = {
    label: "Use dark on white",
    patch: {
      dotsFill: { ...design.dotsFill, mode: "solid", color: "#000000" },
      cornersMatchDots: true,
      background: { ...design.background, mode: "solid", color: "#ffffff" },
      transparentBackground: false,
    },
  };
  if (side === "both") {
    list.push({
      id: "crossing",
      weight: "stop",
      title: "Partly lighter than the background",
      detail: "One part of the pattern is lighter than the background, another part is darker. Scanners need all of it darker, or all of it lighter.",
      fix: darkOnWhite,
    });
  } else if (exact < 2.5) {
    list.push({
      id: "contrast-low",
      weight: "stop",
      title: "Very low contrast",
      detail: "The contrast is {contrast} to 1. Scanners need a clear difference between pattern and background: aim for at least 4 to 1.",
      values: { contrast },
      fix: darkOnWhite,
    });
  } else if (exact < 4) {
    list.push({
      id: "contrast-mid",
      weight: "care",
      title: "Contrast could be stronger",
      detail: "The contrast is {contrast} to 1. Older phones and dim light work best above 4 to 1.",
      values: { contrast },
    });
  }

  if (side === "lighter") {
    list.push({
      id: "inverted",
      weight: "care",
      title: "Light code on dark background",
      detail: "Today's phone cameras read light codes on a dark background, but some older scanners and apps can't.",
      fix: {
        label: "Swap colours",
        patch: {
          dotsFill: { ...design.dotsFill, mode: "solid", color: design.background.color },
          cornersMatchDots: true,
          background: { ...design.background, mode: "solid", color: design.dotsFill.color },
        },
      },
    });
  }

  if (code && !leavesReserve(code, design)) {
    const room = roomForLogo(code, design);
    // More repair is the smaller change, where it is enough.
    const strongest = design.errorCorrection === "H" ? null : encode(content, "H");
    const logoSize = fairLogoSize(code, design);
    list.push({
      id: "logo-reserve",
      weight: "care",
      title: "The logo uses up the reserve",
      detail: "It hides {hidden} of the {spare} bytes that the code can repair, so little is left for scratches and glare.",
      values: { hidden: room?.worst ?? 0, spare: room?.repairs ?? 0 },
      fix:
        strongest && leavesReserve(strongest, { ...design, errorCorrection: "H" })
          ? { label: "Use level H", patch: { errorCorrection: "H" } }
          : logoSize < design.logoSize
            ? { label: "Make the logo smaller", patch: { logoSize } }
            : undefined,
    });
  }

  if (design.quietZone < 2) {
    list.push({
      id: "quiet-zone",
      weight: design.quietZone === 0 ? "stop" : "care",
      title: design.quietZone === 0 ? "No quiet zone" : "Narrow quiet zone",
      detail: "Scanners find a code by the empty border around it. The standard asks for 4 squares; 2 is the least that works in practice.",
      fix: { label: "Set to 4", patch: { quietZone: 4 } },
    });
  }

  if (design.transparentBackground) {
    list.push({
      id: "transparent",
      weight: "note",
      title: "Transparent background",
      detail: "Place the code on a plain, light surface. Busy pictures or dark colours behind it stop it from scanning.",
    });
  }

  if (code) {
    const across = code.size + design.quietZone * 2;
    const least = Math.ceil(across * finest);
    if (width < least) {
      list.push({
        id: "fine-print",
        weight: "care",
        title: "Too fine to print this small",
        detail: "At {width} wide each square would be {square} mm. Print it at least {least} wide, or shorten the content.",
        values: { width: { mm: width }, square: Math.floor((width / across) * 10) / 10, least: { atLeast: least } },
      });
    }
    const pixels = design.size / across;
    if (pixels < 3) {
      const size = [512, 1024, 2048, 4096].find((entry) => entry / across >= 4) ?? 4096;
      list.push({
        id: "small-export",
        weight: "care",
        title: "Export size is small for this content",
        detail: "Each square would be only {pixels} pixels wide. Use a larger size so that it stays sharp.",
        values: { pixels: Math.round(pixels * 10) / 10 },
        fix: design.size < size ? { label: "Use a larger size", patch: { size } } : undefined,
      });
    }
  }
  return list;
}
