import jsQR from "jsqr";
import type { Picture } from "./raster";

/**
 * An independent decoder. It shares no code with the encoder, so when it returns
 * the bytes that went in, the code is right.
 */
export type Found = { bytes: Uint8Array; text: string; corners: { x: number; y: number }[] };

export function read(picture: Picture, polarity: "either" | "dark" | "light" = "either"): Found | null {
  // jsQR has an option for light codes only, but it crashes, so the picture is turned into its negative here.
  const data = polarity === "light" ? picture.data.map((value, at) => (at % 4 === 3 ? value : 255 - value)) : picture.data;
  const found = jsQR(data, picture.width, picture.height, { inversionAttempts: polarity === "either" ? "attemptBoth" : "dontInvert" });
  if (!found) return null;
  const { topLeftCorner, topRightCorner, bottomRightCorner, bottomLeftCorner } = found.location;
  const bytes = new Uint8Array(found.binaryData);
  return { bytes, text: textOf(bytes, found.data), corners: [topLeftCorner, topRightCorner, bottomRightCorner, bottomLeftCorner].map(({ x, y }) => ({ x, y })) };
}

/** UTF-8 if it is valid UTF-8; otherwise what the decoder made of it. */
function textOf(bytes: Uint8Array, fallback: string): string {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return fallback;
  }
}

export const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((byte, at) => byte === b[at]);
