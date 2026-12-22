import { describe, expect, it } from "vitest";
import { DOT_TYPES } from "./design";
import { encode, type Code } from "./encode";
import { box, circle, follow, onPixels, place, trace, type Outline } from "./outline";
import { high, showpiece, wide } from "./showpiece";

/** The area inside an outline; holes count against it. Curves are taken in small steps. */
function area(outline: Outline): number {
  let sum = 0;
  let from = { x: 0, y: 0 };
  let start = from;
  const line = (x: number, y: number) => {
    sum += (from.x * y - x * from.y) / 2;
    from = { x, y };
  };
  follow(outline, {
    move: (x, y) => {
      start = from = { x, y };
    },
    line,
    round: (cx, cy, x, y, fromX, fromY) => {
      for (let step = 1; step <= 40; step += 1) {
        const turn = (step / 40) * (Math.PI / 2);
        // A quarter of a circle around the corner opposite to the given one.
        const [mx, my] = [fromX + x - cx, fromY + y - cy];
        line(mx + (fromX - mx) * Math.cos(turn) + (x - mx) * Math.sin(turn), my + (fromY - my) * Math.cos(turn) + (y - my) * Math.sin(turn));
      }
    },
    close: () => line(start.x, start.y),
  });
  return Math.abs(sum);
}

const { size, dark } = encode("https://example.com/soup", "M") as Code;
const grid = { size, dark: (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && dark[y * size + x] === 1 };
const count = dark.reduce((sum, each) => sum + each, 0);

describe("the part of a code that shows what a shape does", () => {
  it("has squares that touch and some that stand alone, whatever the content", () => {
    for (const content of ["hi", "https://example.com/soup", "WIFI:T:WPA;S:Slow but kind;P:please-be-patient;;", "x".repeat(400)]) {
      const code = encode(content, "M") as Code;
      const { left, top } = showpiece(code);
      const at = (x: number, y: number) => x >= 0 && y >= 0 && x < wide && y < high && code.dark[(top + y) * code.size + left + x] === 1;
      const cells = Array.from({ length: wide * high }, (_, index) => [index % wide, Math.floor(index / wide)] as const).filter(([x, y]) => at(x, y));
      const friends = ([x, y]: readonly [number, number]) => [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].filter(Boolean).length;
      expect(left + wide).toBeLessThanOrEqual(code.size);
      expect(top + high).toBeLessThanOrEqual(code.size);
      expect(cells.filter((cell) => friends(cell) > 1).length, content).toBeGreaterThan(5);
      expect(cells.filter((cell) => !friends(cell)).length, content).toBeGreaterThan(0);
    }
  });
});

describe("outlines", () => {
  it("cover exactly the dark squares", () => {
    expect(area(trace(grid, "square"))).toBeCloseTo(count, 5);
  });

  it("join squares that touch, so that no hairlines show between them", () => {
    const row = trace({ size: 5, dark: (x, y) => y === 2 && x >= 0 && x < 5 }, "square");
    // Its four corners and nothing else: one shape, not five.
    const seen: string[] = [];
    follow(row, { move: () => seen.push("shape"), line: () => seen.push("line"), round: () => seen.push("bend"), close: () => undefined });
    expect(seen).toEqual(["shape", "line", "line", "line", "line"]);
    expect(area(row)).toBeCloseTo(5, 5);
  });

  it("keep enough ink in every shape", () => {
    for (const { value } of DOT_TYPES) {
      const share = area(trace(grid, value)) / count;
      expect(share, value).toBeGreaterThan(0.6);
      expect(share, value).toBeLessThan(1.35);
    }
  });

  it("fill a picture from edge to edge, with every line on a whole pixel", () => {
    // Versions 1, 3, 10, 27 and 40 with a border of four squares, in the sizes that are offered.
    for (const size of [29, 37, 65, 133, 185]) {
      for (const side of [128, 256, 512, 1000, 1024, 2048, 4096]) {
        const at = onPixels(size, side);
        expect([at(0), at(size)], `${size} in ${side}`).toEqual([0, side]);
        for (let line = 0; line < size; line += 1) {
          expect(Math.abs(at(line) - (line * side) / size)).toBeLessThanOrEqual(0.5);
          expect(at(line + 1) - at(line)).toBeGreaterThan(side / size - 1);
          if (side / size >= 4) expect(Number.isInteger(at(line))).toBe(true);
        }
      }
    }
    // Inside a square everything keeps its share: 512 pixels for 37 squares put the first two lines at 14 and 28.
    expect([onPixels(37, 512)(1), onPixels(37, 512)(1.5), onPixels(37, 512)(2)]).toEqual([14, 21, 28]);
  });

  it("move and grow without changing shape", () => {
    expect(area(place(box(0, 0, 2, 3), 10, -4, 2))).toBeCloseTo(24, 5);
    expect(area(circle(0, 0, 1))).toBeCloseTo(Math.PI, 2);
    expect(area([...box(0, 0, 7, 7), ...box(1, 1, 5, 5, 0, true)])).toBeCloseTo(24, 5);
  });
});
