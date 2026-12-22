import { describe, expect, it } from "vitest";
import { DEFAULT_DESIGN, solid } from "@/qr/design";
import type { Picture } from "@/qr/raster";
import { subjectOf } from "@/qr/subject";
import { perform, type Job, type News } from "./jobs";

/** Everything a job tells, if it is stopped after `most` steps. */
const ask = async (job: Job, most = Number.POSITIVE_INFINITY): Promise<News[]> => {
  const news: News[] = [];
  let steps = 0;
  await perform(
    job,
    (each) => news.push(each),
    async () => (steps += 1) <= most,
  );
  return news;
};
const soup = "https://example.com/soup";
const work = { content: soup, design: DEFAULT_DESIGN, logo: null };

describe("the decoder's work", () => {
  it("reads every code of a table back", async () => {
    expect(await ask({ kind: "check", contents: [soup, "https://example.com/bread"], design: DEFAULT_DESIGN, logo: null })).toEqual([
      { kind: "checked", at: 0, good: true },
      { kind: "checked", at: 1, good: true },
      { kind: "done" },
    ]);
  });
  it("does not pass a code that nobody can see", async () => {
    const design = { ...DEFAULT_DESIGN, dotsFill: solid("#fdfdfd") };
    expect(await ask({ kind: "check", contents: [soup], design, logo: null })).toEqual([{ kind: "checked", at: 0, good: false }, { kind: "done" }]);
  });
  it("reads codes of every length back, on light and on dark ground", async () => {
    // Up to 700 letters, of which some fail in a first quick photograph.
    const contents = [0, 5, 12, 20, 33, 40].map((times) => `${soup}/${"leek-and-potato/".repeat(times)}`);
    for (const design of [DEFAULT_DESIGN, { ...DEFAULT_DESIGN, dotsFill: solid("#ffd22e"), background: solid("#16130b") }]) {
      const news = await ask({ kind: "check", contents, design, logo: null });
      expect(news.filter((each) => each.kind === "checked" && each.good)).toHaveLength(contents.length);
    }
  });
  it("looks through all sizes of a picture and says so when there is no code in it", async () => {
    const blank: Picture = { width: 60, height: 60, data: new Uint8ClampedArray(60 * 60 * 4).fill(255) };
    const { picture } = subjectOf(soup, DEFAULT_DESIGN) as NonNullable<ReturnType<typeof subjectOf>>;
    expect(await ask({ kind: "read", pictures: [blank, picture] })).toEqual([{ kind: "found", text: soup }]);
    expect(await ask({ kind: "read", pictures: [blank] })).toEqual([{ kind: "found", text: null }]);
  });
  it("measures the smallest code that still reads", async () => {
    const [news] = await ask({ kind: "measure", ...work });
    expect(news).toMatchObject({ kind: "measured", modules: 33 });
    expect((news as { pixels: number }).pixels).toBeLessThan(2.5);
  });
  it("stops as soon as there is something newer to do", async () => {
    expect(await ask({ kind: "measure", ...work }, 2)).toEqual([]);
    expect(await ask({ kind: "check", contents: [soup, soup, soup], design: DEFAULT_DESIGN, logo: null }, 1)).toEqual([{ kind: "checked", at: 0, good: true }]);
  });
  it("has nothing to say about content that fits no code", async () => {
    expect(await ask({ kind: "measure", ...work, content: "x".repeat(4000) })).toEqual([{ kind: "done" }]);
  });
});
