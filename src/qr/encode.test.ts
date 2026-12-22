import qrcode from "qrcode-generator";
import { describe, expect, it } from "vitest";
import { damage, encode, freeLevel, levels, role, roomFor, versionFor, type Code, type Level } from "./encode";
import type { Picture } from "./raster";
import { read } from "./reader";

/** The encoder against another one, against the published capacities, and against a decoder. */

const paint = ({ size, dark }: Code, scale = 4, quiet = 4): Picture => {
  const width = (size + quiet * 2) * scale;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < size * scale; y += 1) {
    for (let x = 0; x < size * scale; x += 1) {
      if (dark[Math.floor(y / scale) * size + Math.floor(x / scale)]) data.fill(0, ((y + quiet * scale) * width + x + quiet * scale) * 4, ((y + quiet * scale) * width + x + quiet * scale) * 4 + 3);
    }
  }
  return { width, height: width, data };
};
const bytesFor = (version: number, level: Level) => Math.floor((roomFor(version, level) * 8 - 4 - (version < 10 ? 8 : 16)) / 8);
const letters = "abcdefghijklmnopqrstuvwxyz!?#";
const filler = (length: number, seed: number) => Array.from({ length }, (_, at) => letters[(at * 7 + seed) % letters.length]).join("");

describe("encoder", () => {
  it("draws the same squares as another encoder", () => {
    for (const version of [1, 2, 6, 7, 14, 21, 27, 32, 40]) {
      for (const level of levels) {
        const text = filler(bytesFor(version, level), version);
        const other = qrcode(version as Parameters<typeof qrcode>[0], level);
        other.addData(text, "Byte");
        other.make();
        const size = other.getModuleCount();
        const matches = Array.from({ length: 8 }, (_, mask) => {
          const code = encode(text, level, { version, mask });
          return !!code && code.size === size && code.dark.every((dark, at) => !!dark === other.isDark(Math.floor(at / size), at % size));
        });
        // Which of the eight masks is best is a matter of taste; the squares under it are not.
        expect(matches.filter(Boolean), `${version}-${level}`).toHaveLength(1);
      }
    }
  });

  it("holds as much as the standard says", () => {
    const longest = (sign: string, level: Level) => {
      let [low, high] = [1, 8000];
      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if (versionFor(sign.repeat(middle), level)) low = middle;
        else high = middle - 1;
      }
      return low;
    };
    expect(longest("1", "L")).toBe(7089);
    expect(longest("A", "L")).toBe(4296);
    expect(longest("a", "L")).toBe(2953);
    expect(longest("a", "H")).toBe(1273);
    expect(encode("a".repeat(2954), "L")).toBeNull();
  });

  it("reads back in every kind of writing", () => {
    for (const text of ["https://example.com/soup", "HTTPS://EXAMPLE.COM/SOUP", "0123456789", "Grüße, 日本語, العربية, 🎷", "A1".repeat(100), `${"x".repeat(200)}${"1234567890".repeat(20)}`]) {
      for (const level of levels) {
        const code = encode(text, level);
        expect(code && read(paint(code))?.text, `${text.slice(0, 20)} ${level}`).toBe(text);
      }
    }
  });

  it("mixes digits, capitals and bytes to stay small", () => {
    const digits = `tel:${"4".repeat(60)}`;
    expect(versionFor(digits, "M")).toBeLessThan(versionFor(`tel:${"x".repeat(60)}`, "M") ?? 0);
  });

  it("leaves out version 23, which the usual decoder misreads", () => {
    const full = bytesFor(23, "M");
    expect(versionFor(filler(full, 1), "M")).toBe(24);
    expect(versionFor(filler(bytesFor(22, "M"), 1), "M")).toBe(22);
  });

  it("knows how much of it may be hidden", () => {
    const code = encode("https://example.com/soup", "H") as Code;
    expect(damage(code, () => false).worst).toBe(0);
    expect(damage(code, () => true).worst).toBeGreaterThan(code.repairs);
    // One square hides one byte, wherever it is.
    const at = code.role.findIndex((each, index) => each === role.data && code.word[index] >= 0);
    expect(damage(code, (x, y) => y * code.size + x === at).worst).toBe(1);
  });

  it("gives more repair where it costs nothing", () => {
    const content = "https://example.com";
    const level = freeLevel(content, "L");
    expect(levels.indexOf(level)).toBeGreaterThan(0);
    expect(versionFor(content, level)).toBe(versionFor(content, "L"));
  });
});
