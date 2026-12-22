import { role as roles, type Code } from "./encode";

/** The part of a code that stands for the whole on the choices of a pattern, in squares. */
export const wide = 9;
export const high = 6;

/**
 * Where a code's pattern shows best what a shape does with it: squares that touch, in
 * lines and corners, one or two that stand alone, and as much light as dark. The small
 * marks that a code has besides its corners would pass for another corner here.
 */
export function showpiece({ size, dark, role }: Code): { left: number; top: number } {
  const at = (x: number, y: number) => dark[y * size + x] === 1;
  let best = { left: 9, top: 9, score: Number.NEGATIVE_INFINITY };
  // Clear of the corner marks. A large code has more than enough in its first quarter.
  const end = Math.min(size, 49);
  for (let top = 9; top <= end - high; top += 1) {
    for (let left = 9; left <= end - wide; left += 1) {
      let [filled, joined, alone, marked] = [0, 0, 0, 0];
      for (let y = top; y < top + high; y += 1) {
        for (let x = left; x < left + wide; x += 1) {
          if (role[y * size + x] !== roles.data) marked += 1;
          if (!at(x, y)) continue;
          filled += 1;
          const right = x + 1 < left + wide && at(x + 1, y);
          const below = y + 1 < top + high && at(x, y + 1);
          joined += Number(right) + Number(below);
          if (!right && !below && !(x > left && at(x - 1, y)) && !(y > top && at(x, y - 1))) alone += 1;
        }
      }
      const score = joined + Math.min(2, alone) * 3 - Math.abs(filled - (wide * high) / 2) * 2 - marked * 2;
      if (score > best.score) best = { left, top, score };
    }
  }
  return best;
}
