"use client";

import { getMatrixInfo, type QRDesign } from "./design";
import { loadImage, renderBlob } from "./render";

export type VerifyStatus = "idle" | "checking" | "pass" | "fail";

/**
 * Decode the rendered code with an independent QR decoder (jsQR) and make
 * sure it returns exactly the bytes we meant to encode. This runs entirely
 * in the browser.
 */
export async function verifyScannable(payload: string, design: QRDesign): Promise<boolean> {
  const { moduleCount } = getMatrixInfo(payload, design.errorCorrection);
  // Render with ~6px per module — similar to a phone camera's view of a print.
  const size = Math.min(1400, Math.max(480, (moduleCount + 2 * Math.max(design.quietZone, 1)) * 6));
  const blob = await renderBlob(payload, design, "png", size);
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return false;
    // Check the code exactly as exported. A transparent code is checked as
    // if placed on a white surface.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const { default: jsQR } = await import("jsqr");
    const result = jsQR(data, width, height, { inversionAttempts: "attemptBoth" });
    if (!result) return false;
    const expected = new TextEncoder().encode(payload);
    const got = result.binaryData;
    if (got.length !== expected.length) return false;
    for (let i = 0; i < got.length; i++) if (got[i] !== expected[i]) return false;
    return true;
  } finally {
    URL.revokeObjectURL(url);
  }
}
