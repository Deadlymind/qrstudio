import { trace, type Outline } from "@/qr/outline";

/** The people and animals of the street. They are drawn like the codes are: squares, here 10 cm wide. */

const drawing = (rows: readonly string[]): { outline: Outline; width: number; height: number } => {
  const width = Math.max(...rows.map((row) => row.length));
  const size = Math.max(width, rows.length);
  return { outline: trace({ size, dark: (x, y) => x >= 0 && y >= 0 && rows[y]?.[x] === "#" }, "square"), width, height: rows.length };
};

/** 1.7 m tall, holding a phone up at arm's length. */
export const person = drawing([
  "....###.",
  "....###.",
  "....###.",
  ".....#..",
  "#.#####.",
  "########",
  "...##.##",
  "...##.##",
  "...#####",
  "...####.",
  "...####.",
  "...#.##.",
  "...#.##.",
  "...#.##.",
  "...#.##.",
  "...#.##.",
  "..##.###",
]);
/** Where the phone is: metres from the left edge of the figure and above the ground. */
export const phoneAt = { x: 0.05, y: 1.25 };

export const goat = drawing([
  "#.#.......",
  "###.......",
  "####.....#",
  "#.#######.",
  ".########.",
  "..#######.",
  "..#.#.#.#.",
  "..#.#.#.#.",
]);

export const parrot = drawing([".##", "###", ".##", "..#"]);
