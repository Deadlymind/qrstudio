import { follow, type Outline } from "./outline";
import { gradientLine, type Scene } from "./scene";
import type { Fill } from "./design";
import { parseHex } from "./colour";

/**
 * Draws a scene into pixels without a canvas, so that the scan test gives the same
 * answer in a worker, in every browser and in the unit tests.
 */
export type Picture = { width: number; height: number; data: Uint8ClampedArray };

/** Adds one edge to a buffer of signed areas; a running sum over each row then gives the exact coverage. */
function edge(buffer: Float32Array, stride: number, height: number, ax: number, ay: number, bx: number, by: number): void {
  if (ay === by) return;
  const sign = ay < by ? 1 : -1;
  const [x0, y0, x1, y1] = ay < by ? [ax, ay, bx, by] : [bx, by, ax, ay];
  const slope = (x1 - x0) / (y1 - y0);
  let x = x0;
  const last = Math.min(height, Math.ceil(y1));
  for (let y = Math.max(0, Math.floor(y0)); y < last; y += 1) {
    const row = y * stride;
    const high = Math.min(y + 1, y1) - Math.max(y, y0);
    const next = x + slope * high;
    const area = high * sign;
    const left = Math.min(x, next);
    const right = Math.max(x, next);
    const first = Math.floor(left);
    const end = Math.ceil(right);
    if (end <= first + 1) {
      const share = (x + next) / 2 - first;
      buffer[row + first] += area - area * share;
      buffer[row + first + 1] += area * share;
    } else {
      const scale = 1 / (right - left);
      const inFirst = left - first;
      const head = 0.5 * scale * (1 - inFirst) * (1 - inFirst);
      const inLast = right - end + 1;
      const tail = 0.5 * scale * inLast * inLast;
      buffer[row + first] += area * head;
      if (end === first + 2) buffer[row + first + 1] += area * (1 - head - tail);
      else {
        const second = scale * (1.5 - inFirst);
        buffer[row + first + 1] += area * (second - head);
        for (let at = first + 2; at < end - 1; at += 1) buffer[row + at] += area * scale;
        buffer[row + end - 1] += area * (1 - (second + (end - first - 3) * scale) - tail);
      }
      buffer[row + end] += area * tail;
    }
    x = next;
  }
}

/** Signed areas of an outline; the running sum of a row is how much of each pixel is inside. */
export function cover(outline: Outline, scale: number, width: number, height: number): { buffer: Float32Array; stride: number } {
  const stride = width + 2;
  const buffer = new Float32Array(stride * height);
  let startX = 0;
  let startY = 0;
  let penX = 0;
  let penY = 0;
  const to = (x: number, y: number) => {
    edge(buffer, stride, height, penX, penY, x, y);
    penX = x;
    penY = y;
  };
  follow(outline, {
    move: (x, y) => {
      startX = penX = x * scale;
      startY = penY = y * scale;
    },
    line: (x, y) => to(x * scale, y * scale),
    round: (cx, cy, x, y, fromX, fromY) => {
      // The middle of the quarter circle lies opposite the corner it rounds.
      const mx = fromX + x - cx;
      const my = fromY + y - cy;
      const steps = Math.min(12, 2 + Math.ceil((Math.abs(x - fromX) + Math.abs(y - fromY)) * scale * 0.35));
      for (let step = 1; step <= steps; step += 1) {
        const angle = (step / steps) * (Math.PI / 2);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        to((mx + (fromX - mx) * cos + (x - mx) * sin) * scale, (my + (fromY - my) * cos + (y - my) * sin) * scale);
      }
    },
    close: () => to(startX, startY),
  });
  return { buffer, stride };
}

/** The colour of a fill at a place of the scene. */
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

/** `scale` is pixels per module; a scene without a ground is laid on white, as paper would be. */
export function rasterize(scene: Scene, scale: number, logo: Picture | null = null): Picture {
  const width = Math.max(1, Math.round(scene.size * scale));
  const height = width;
  const data = new Uint8ClampedArray(width * height * 4);
  const colour = [255, 255, 255];
  const ground = scene.ground && colourAt(scene.ground, scene.size);
  for (let y = 0, at = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1, at += 4) {
      ground?.((x + 0.5) / scale, (y + 0.5) / scale, colour);
      data[at] = colour[0];
      data[at + 1] = colour[1];
      data[at + 2] = colour[2];
      data[at + 3] = 255;
    }
  }
  for (const layer of scene.layers) {
    const { buffer, stride } = cover(layer.outline, scale, width, height);
    const paint = colourAt(layer.fill, scene.size);
    const flat = layer.fill.mode === "solid";
    if (flat) paint(0, 0, colour);
    for (let y = 0; y < height; y += 1) {
      let sum = 0;
      for (let x = 0; x < width; x += 1) {
        sum += buffer[y * stride + x];
        const share = Math.min(1, Math.abs(sum));
        if (share < 0.004) continue;
        if (!flat) paint((x + 0.5) / scale, (y + 0.5) / scale, colour);
        const at = (y * width + x) * 4;
        for (let part = 0; part < 3; part += 1) data[at + part] += (colour[part] - data[at + part]) * share;
      }
    }
  }
  if (scene.logo && logo) {
    const { x, y, width: wide, height: high } = scene.logo;
    const x0 = x * scale;
    const y0 = y * scale;
    for (let py = Math.max(0, Math.floor(y0)); py < Math.min(height, y0 + high * scale); py += 1) {
      for (let px = Math.max(0, Math.floor(x0)); px < Math.min(width, x0 + wide * scale); px += 1) {
        const u = Math.min(logo.width - 1, Math.max(0, Math.floor(((px + 0.5 - x0) / (wide * scale)) * logo.width)));
        const v = Math.min(logo.height - 1, Math.max(0, Math.floor(((py + 0.5 - y0) / (high * scale)) * logo.height)));
        const from = (v * logo.width + u) * 4;
        const share = logo.data[from + 3] / 255;
        const at = (py * width + px) * 4;
        for (let part = 0; part < 3; part += 1) data[at + part] += (logo.data[from + part] - data[at + part]) * share;
      }
    }
  }
  return { width, height, data };
}
