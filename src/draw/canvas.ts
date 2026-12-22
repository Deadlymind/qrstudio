"use client";
import { picture } from "@/kit";
import type { Fill } from "@/qr/design";
import { follow, onPixels, type Outline } from "@/qr/outline";
import type { Picture } from "@/qr/raster";
import { gradientLine, type Scene } from "@/qr/scene";
import { sceneToSvg } from "@/qr/svg";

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

/** How far a curve bends towards its corner to pass for a quarter of a circle. */
const bow = 0.5523;

function pathOf(outline: Outline, at: (value: number) => number): Path2D {
  const path = new Path2D();
  follow(outline, {
    move: (x, y) => path.moveTo(at(x), at(y)),
    line: (x, y) => path.lineTo(at(x), at(y)),
    round: (cx, cy, x, y, fromX, fromY) => {
      const [ax, ay, bx, by, px, py] = [at(fromX), at(fromY), at(x), at(y), at(cx), at(cy)];
      path.bezierCurveTo(ax + (px - ax) * bow, ay + (py - ay) * bow, bx + (px - bx) * bow, by + (py - by) * bow, bx, by);
    },
    close: () => path.closePath(),
  });
  return path;
}

/** Fills a square of `side` pixels at the pen's origin with the code. */
export function drawScene(pen: Pen, scene: Scene, side: number, logo: CanvasImageSource | null, paper: string | null = null): void {
  pen.save();
  if (paper) {
    pen.fillStyle = paper;
    pen.fillRect(0, 0, side, side);
  }
  if (scene.ground) {
    pen.fillStyle = paint(pen, scene.ground, side);
    pen.fillRect(0, 0, side, side);
  }
  const at = onPixels(scene.size, side);
  for (const { outline, fill } of scene.layers) {
    pen.fillStyle = paint(pen, fill, side);
    pen.fill(pathOf(outline, at));
  }
  if (scene.logo && logo) {
    const scale = side / scene.size;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(logo, scene.logo.x * scale, scene.logo.y * scale, scene.logo.width * scale, scene.logo.height * scale);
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

function loadImage(address: string): Promise<HTMLImageElement> {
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

type PictureFormat = "png" | "jpeg" | "webp";
export const mimeOf = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml", pdf: "application/pdf", zip: "application/zip" } as const;

export class FormatError extends Error {}

/** `width` is the printed width in metres. */
export async function scenePicture(scene: Scene, format: PictureFormat, side: number, width?: number): Promise<Blob> {
  const { canvas, pen } = newCanvas(side, side);
  // A JPEG has no see-through parts; they would turn black.
  drawScene(pen, scene, side, scene.logo ? await logoImage(scene.logo.src) : null, format === "jpeg" ? "#ffffff" : null);
  const blob = await picture(canvas, mimeOf[format], 0.95);
  canvas.width = canvas.height = 0;
  // Browsers that cannot write a format silently make a PNG instead.
  if (blob.type !== mimeOf[format]) throw new FormatError(format);
  if (!width) return blob;
  const { withDensity } = await import("@/files/density");
  return new Blob([withDensity(new Uint8Array(await blob.arrayBuffer()), side, width)], { type: blob.type });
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
