import type { Outline } from "@/qr/outline";

/**
 * Finds the edges of drawn letters (marching squares). Words on print pieces become
 * outlines this way, so that a PDF or SVG looks the same on every computer, in every
 * script, without carrying a font.
 */

type Point = { x: number; y: number };

const directions = 16;

/**
 * How much ink each pixel of a drawn line needs, 0 to 1. Letters are drawn in black and
 * count as they are. Emoji bring their own colours, but words are printed in one: what is
 * dark in them gets filled, and what is light gets an edge of `rim` pixels.
 */
export function inkOf(data: ArrayLike<number>, width: number, height: number, rim: number): Float32Array {
  const solid = new Float32Array(width * height);
  const coloured: number[] = [];
  for (let at = 0; at < solid.length; at += 1) {
    const there = data[at * 4 + 3];
    solid[at] = there / 255;
    if (there > 8 && data[at * 4] + data[at * 4 + 1] + data[at * 4 + 2] > 24) coloured.push(at);
  }
  if (!coloured.length) return solid;
  const around = Array.from({ length: directions }, (_, at) => [Math.round(Math.cos((at * 2 * Math.PI) / directions) * rim), Math.round(Math.sin((at * 2 * Math.PI) / directions) * rim)]);
  const out = solid.slice();
  for (const at of coloured) {
    const x = at % width;
    const y = (at - x) / width;
    const light = (0.3 * data[at * 4] + 0.59 * data[at * 4 + 1] + 0.11 * data[at * 4 + 2]) / 255;
    // The least cover on a circle around the pixel says whether the edge is near.
    let least = 1;
    for (const [right, down] of around) {
      const [column, row] = [x + right, y + down];
      least = Math.min(least, column < 0 || row < 0 || column >= width || row >= height ? 0 : solid[row * width + column]);
    }
    out[at] = solid[at] * Math.max(1 - least, Math.min(1, Math.max(0, (0.6 - light) * 8 + 0.5)));
  }
  return out;
}

/** How far the points of a run stay from the straight line between its ends. */
function thin(points: readonly Point[], from: number, to: number, tolerance: number, keep: Uint8Array): void {
  const stack: [number, number][] = [[from, to]];
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    const { x: ax, y: ay } = points[a];
    const dx = points[b].x - ax;
    const dy = points[b].y - ay;
    const length = Math.hypot(dx, dy);
    let worst = tolerance;
    let at = -1;
    for (let index = a + 1; index < b; index += 1) {
      const { x, y } = points[index];
      const off = length > 1e-9 ? Math.abs((x - ax) * dy - (y - ay) * dx) / length : Math.hypot(x - ax, y - ay);
      if (off > worst) {
        worst = off;
        at = index;
      }
    }
    if (at < 0) continue;
    keep[at] = 1;
    stack.push([a, at], [at, b]);
  }
}

/**
 * `cover` holds how much of each pixel is inside a letter, 0 to 1. The outline is in
 * pixels; letters run clockwise and their holes the other way.
 */
export function contours(cover: ArrayLike<number>, width: number, height: number, tolerance = 0.12): Outline {
  const value = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : cover[y * width + x]);
  // One row and column more on each side, so that shapes at the rim are closed.
  const across = width + 2;
  const down = height + 2;
  const count = across * down * 2;
  const next = new Int32Array(count).fill(-1);
  const flat = (x: number, y: number) => (y * across + x) * 2;
  const upright = (x: number, y: number) => (y * across + x) * 2 + 1;
  for (let y = 0; y < down - 1; y += 1) {
    for (let x = 0; x < across - 1; x += 1) {
      const tl = value(x - 1, y - 1);
      const tr = value(x, y - 1);
      const br = value(x, y);
      const bl = value(x - 1, y);
      const kind = (tl >= 0.5 ? 1 : 0) | (tr >= 0.5 ? 2 : 0) | (br >= 0.5 ? 4 : 0) | (bl >= 0.5 ? 8 : 0);
      if (kind === 0 || kind === 15) continue;
      const top = flat(x, y);
      const bottom = flat(x, y + 1);
      const left = upright(x, y);
      const right = upright(x + 1, y);
      const joined = (tl + tr + br + bl) / 4 >= 0.5;
      switch (kind) {
        case 1: next[top] = left; break;
        case 2: next[right] = top; break;
        case 3: next[right] = left; break;
        case 4: next[bottom] = right; break;
        case 5:
          next[top] = joined ? right : left;
          next[bottom] = joined ? left : right;
          break;
        case 6: next[bottom] = top; break;
        case 7: next[bottom] = left; break;
        case 8: next[left] = bottom; break;
        case 9: next[top] = bottom; break;
        case 10:
          next[right] = joined ? bottom : top;
          next[left] = joined ? top : bottom;
          break;
        case 11: next[right] = bottom; break;
        case 12: next[left] = right; break;
        case 13: next[top] = right; break;
        default: next[left] = top;
      }
    }
  }
  const pointOn = (edge: number): Point => {
    const cell = edge >> 1;
    const x = cell % across;
    const y = Math.floor(cell / across);
    const a = value(x - 1, y - 1);
    if (edge & 1) return { x: x - 0.5, y: y - 0.5 + (0.5 - a) / (value(x - 1, y) - a) };
    return { x: x - 0.5 + (0.5 - a) / (value(x, y - 1) - a), y: y - 0.5 };
  };
  const out: Outline = [];
  for (let start = 0; start < count; start += 1) {
    if (next[start] < 0) continue;
    const points: Point[] = [];
    let edge = start;
    while (next[edge] >= 0) {
      points.push(pointOn(edge));
      const after = next[edge];
      next[edge] = -1;
      edge = after;
    }
    if (points.length < 4) continue;
    // Cut the loop at its first point and the one furthest from it, then straighten both halves.
    let far = 0;
    points.forEach((point, at) => {
      if (Math.hypot(point.x - points[0].x, point.y - points[0].y) > Math.hypot(points[far].x - points[0].x, points[far].y - points[0].y)) far = at;
    });
    const closed = [...points, points[0]];
    const keep = new Uint8Array(closed.length);
    keep[0] = keep[far] = 1;
    thin(closed, 0, far, tolerance, keep);
    thin(closed, far, closed.length - 1, tolerance, keep);
    const kept = points.filter((_, at) => keep[at]);
    if (kept.length < 3) continue;
    kept.forEach(({ x, y }, at) => out.push(at ? 1 : 0, x, y));
    out.push(3);
  }
  return out;
}
