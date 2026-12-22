import { describe, expect, it } from "vitest";
import { longestWord } from "./girth";

describe("the room a label needs", () => {
  it("is about what the page's face takes at 13 px", () => {
    // Widths of these words in Rubik, medium weight
    for (const [word, width] of [["Corporate", 64], ["Sonnenuntergang", 114], ["Arredondado", 82], ["Заокруглені", 79], ["Корпоративный", 104]] as const) {
      expect(Math.abs(longestWord([word]) - width), word).toBeLessThanOrEqual(5);
    }
  });

  it("is that of the longest word, because labels break between words", () => {
    expect(longestWord(["Classy rounded", "Bars"])).toBe(longestWord(["rounded"]));
    expect(longestWord([])).toBe(0);
  });

  it("keeps a few Chinese or Japanese characters together, but not a whole line of them", () => {
    expect(longestWord(["夕焼け"])).toBe(39);
    expect(longestWord(["エメラルドミント"])).toBe(78);
  });

  it("takes accents for nothing", () => {
    expect(longestWord(["Pointillé".normalize("NFD")])).toBe(longestWord(["Pointille"]));
  });
});
