"use client";

import type QRCodeStylingType from "qr-code-styling";
import type { FileExtension, Options } from "qr-code-styling";
import { buildStylingOptions, getMatrixInfo, type QRDesign } from "./design";

type QRCodeStylingCtor = typeof QRCodeStylingType;

let ctorPromise: Promise<QRCodeStylingCtor> | null = null;

/** qr-code-styling touches `window` on import, so load it lazily in the browser. */
export function loadQRCodeStyling(): Promise<QRCodeStylingCtor> {
  if (!ctorPromise) ctorPromise = import("qr-code-styling").then((m) => m.default);
  return ctorPromise;
}

export async function createQR(options: Partial<Options>) {
  const QRCodeStyling = await loadQRCodeStyling();
  return new QRCodeStyling(options);
}

export type ExportFormat = "png" | "jpeg" | "svg" | "webp";

export async function renderBlob(
  payload: string,
  design: QRDesign,
  format: ExportFormat,
  size = design.size,
): Promise<Blob> {
  const { moduleCount } = getMatrixInfo(payload, design.errorCorrection);
  const options = buildStylingOptions({
    payload,
    design,
    moduleCount,
    size,
    type: format === "svg" ? "svg" : "canvas",
    forceOpaque: format === "jpeg",
  });
  const qr = await createQR(options);
  const raw = await qr.getRawData(format as FileExtension);
  if (!raw || !(raw instanceof Blob)) throw new Error("Could not render the QR code.");
  return raw;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = src;
  });
}

/**
 * Downscale an uploaded logo to at most `max` px on its longest side and
 * re-encode it as PNG so saved designs stay small in localStorage.
 */
export async function prepareLogo(file: File, max = 512): Promise<string> {
  if (file.type === "image/svg+xml") {
    // Rasterise SVG so canvas exports are not blocked by tainting rules.
    const text = await file.text();
    const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
    // A vector logo is drawn at full size: a 24 px icon kept at 24 px came out blurred in the code.
    return rasterize(await loadImage(svgUrl), max, true);
  }
  const url = URL.createObjectURL(file);
  try {
    return rasterize(await loadImage(url), max);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function rasterize(img: HTMLImageElement, max: number, upscale = false): string {
  const w = img.naturalWidth || max;
  const h = img.naturalHeight || max;
  const scale = upscale ? max / Math.max(w, h) : Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

/** Small PNG thumbnail for the saved-designs gallery. */
export async function renderThumbnail(payload: string, design: QRDesign): Promise<string> {
  const blob = await renderBlob(payload, { ...design, size: 200 }, "png", 200);
  return blobToDataUrl(blob);
}
