"use client";
import { gradientLine, type Scene } from "@/qr/scene";
import type { Fill } from "@/qr/design";
import type { Picture } from "@/qr/raster";
import { pathData, sceneToSvg } from "@/qr/svg";

/** Drawing codes in the browser: on canvases, and into picture files. */

type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function paint(pen: Pen, fill: Fill, size: number): string | CanvasGradient {
  if (fill.mode === "solid") return fill.color;
  let gradient: CanvasGradient;
  if (fill.mode === "radial") gradient = pen.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  else {
    const { x1, y1, x2, y2 } = gradientLine(fill.rotation, size);
    gradient = pen.createLinearGradient(x1, y1, x2, y2);
  }
  gradient.addColorStop(0, fill.color);
  gradient.addColorStop(1, fill.color2);
  return gradient;
}

/** Fills a square of `side` pixels at the pen's origin with the code. */
export function drawScene(pen: Pen, scene: Scene, side: number, logo: CanvasImageSource | null, paper: string | null = null): void {
  const { size } = scene;
  pen.save();
  if (paper) {
    pen.fillStyle = paper;
    pen.fillRect(0, 0, side, side);
  }
  if (scene.ground) {
    pen.fillStyle = paint(pen, scene.ground, side);
    pen.fillRect(0, 0, side, side);
  }
  // Whole pixels per module keep every edge sharp; what is left over goes to the quiet zone.
  const whole = Math.floor(side / size);
  const scale = whole >= 2 ? whole : side / size;
  const rest = whole >= 2 ? Math.floor((side - whole * size) / 2) : 0;
  pen.translate(rest, rest);
  pen.scale(scale, scale);
  for (const { outline, fill } of scene.layers) {
    pen.fillStyle = paint(pen, fill, size);
    pen.fill(new Path2D(pathData(outline)));
  }
  if (scene.logo && logo) {
    pen.imageSmoothingQuality = "high";
    pen.drawImage(logo, scene.logo.x, scene.logo.y, scene.logo.width, scene.logo.height);
  }
  pen.restore();
}

export function newCanvas(width: number, height: number): { canvas: HTMLCanvasElement; pen: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) throw new Error("This browser cannot draw pictures.");
  return { canvas, pen };
}

/* -------------------------------- logos --------------------------------- */

const images = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(address: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = "async";
  image.src = address;
  return image.decode().then(() => image);
}

/** The logo of a design, decoded once. */
export function logoImage(source: string): Promise<HTMLImageElement> {
  let known = images.get(source);
  if (!known) {
    known = loadImage(source);
    known.catch(() => images.delete(source));
    images.set(source, known);
    if (images.size > 12) images.delete(images.keys().next().value as string);
  }
  return known;
}

const pixels = new Map<string, Promise<Picture>>();
/** The logo as pixels, at most `most` of them each way. */
export function logoPicture(source: string, most = 96): Promise<Picture> {
  const key = `${most}:${source}`;
  let known = pixels.get(key);
  if (!known) {
    known = logoImage(source).then((image) => {
      const scale = Math.min(1, most / Math.max(image.naturalWidth, image.naturalHeight, 1));
      const { canvas, pen } = newCanvas(image.naturalWidth * scale, image.naturalHeight * scale);
      pen.imageSmoothingQuality = "high";
      pen.drawImage(image, 0, 0, canvas.width, canvas.height);
      const { data, width, height } = pen.getImageData(0, 0, canvas.width, canvas.height);
      return { data, width, height };
    });
    known.catch(() => pixels.delete(key));
    pixels.set(key, known);
    if (pixels.size > 12) pixels.delete(pixels.keys().next().value as string);
  }
  return known;
}

/* -------------------------------- files --------------------------------- */

export type PictureFormat = "png" | "jpeg" | "webp";
export const mimeOf = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml", pdf: "application/pdf", zip: "application/zip" } as const;

export class FormatError extends Error {}

export async function toBlob(canvas: HTMLCanvasElement, format: PictureFormat): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeOf[format], 0.95));
  if (!blob) throw new Error("The picture is too large for this browser.");
  // Browsers that cannot write a format silently make a PNG instead.
  if (blob.type !== mimeOf[format]) throw new FormatError(format);
  return blob;
}

/** Tells programs how large the picture is meant to be printed. */
async function withPrintSize(png: Blob, side: number, width: number): Promise<Blob> {
  const { crc32 } = await import("@/files/zip");
  const bytes = new Uint8Array(await png.arrayBuffer());
  const perMetre = Math.round(side / width);
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set([112, 72, 89, 115], 4); // pHYs
  view.setUint32(8, perMetre);
  view.setUint32(12, perMetre);
  chunk[16] = 1;
  view.setUint32(17, crc32(chunk.subarray(4, 17)));
  // Right behind the header, which is always 33 bytes long.
  return new Blob([bytes.subarray(0, 33), chunk, bytes.subarray(33)], { type: png.type });
}

/** `width` is the printed width in metres. */
export async function scenePicture(scene: Scene, format: PictureFormat, side: number, width?: number): Promise<Blob> {
  const { canvas, pen } = newCanvas(side, side);
  // A JPEG has no see-through parts; they would turn black.
  drawScene(pen, scene, side, scene.logo ? await logoImage(scene.logo.src) : null, format === "jpeg" ? "#ffffff" : null);
  const blob = await toBlob(canvas, format);
  canvas.width = canvas.height = 0;
  return format === "png" && width ? withPrintSize(blob, side, width) : blob;
}

export const sceneSvgFile = (scene: Scene, side: number, title: string): Blob => new Blob([sceneToSvg(scene, String(side), title)], { type: mimeOf.svg });

/* ---------------------------- added pictures ----------------------------- */

/** Reads a picture file; a vector is drawn large, because it has no size of its own. */
export async function imageOf(file: Blob): Promise<HTMLImageElement> {
  if (file.type === "image/svg+xml") {
    // As a data address the canvas stays readable in every browser.
    return loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(await file.text())}`);
  }
  const address = URL.createObjectURL(file);
  try {
    return await loadImage(address);
  } finally {
    URL.revokeObjectURL(address);
  }
}

/** Makes a logo small enough to keep: a PNG with at most 512 pixels each way. */
export async function makeLogo(file: Blob, most = 512): Promise<{ logo: string; shape: number }> {
  const image = await imageOf(file);
  const width = image.naturalWidth || most;
  const height = image.naturalHeight || most;
  const scale = file.type === "image/svg+xml" ? most / Math.max(width, height) : Math.min(1, most / Math.max(width, height));
  const { canvas, pen } = newCanvas(width * scale, height * scale);
  pen.imageSmoothingQuality = "high";
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { logo: canvas.toDataURL("image/png"), shape: canvas.width / canvas.height };
}

/** One picture at several sizes: decoders find codes that are neither tiny nor huge. */
export function sizesOf(image: HTMLImageElement): Picture[] {
  const width = image.naturalWidth || 1000;
  const height = image.naturalHeight || 1000;
  const long = Math.max(width, height);
  const wanted = [1000, 600, 1600, 400, 2400].filter((side, at) => side <= long || (at === 0 && long >= 1000)).concat(long < 1000 ? [long, long * 2] : []);
  return [...new Set(wanted)].map((side) => {
    const { canvas, pen } = newCanvas((width * side) / long, (height * side) / long);
    pen.fillStyle = "#ffffff";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    // A code grown to twice its size needs a clear edge as well.
    pen.imageSmoothingEnabled = side <= long;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
    return { data, width: canvas.width, height: canvas.height };
  });
}
