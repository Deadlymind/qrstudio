import { describe, expect, it } from "vitest";
import { adviseOn } from "./advice";
import { finish } from "@/work/steps";
import { remediesFor, verdictAt } from "./bench";
import { photograph } from "./camera";
import { applyTemplate, DEFAULT_DESIGN, solid, TEMPLATES, type QRDesign } from "./design";
import { distanceFor, honest, pixelsFor, widthFor } from "./distance";
import { fewestPixels } from "./reach";
import { read } from "./reader";
import { subjectOf } from "./subject";
import { trialIds, usualFor } from "./trials";

const link = "https://qrstudio.deadlymind.com";
const subject = (design: Partial<QRDesign> = {}, content = link) => {
  const made = subjectOf(content, { ...DEFAULT_DESIGN, ...design });
  if (!made) throw new Error("too long");
  return made;
};
const measured = (design: Partial<QRDesign> = {}, content = link) => {
  const made = subject(design, content);
  const pixels = finish(fewestPixels(made));
  return pixels === null ? null : honest(distanceFor(0.12, made.modules, pixels));
};

describe("reading distance", () => {
  it("gives the figure the start page shows", () => {
    expect(measured()).toBe(3);
  });
  it("is shorter for more content and never better for less contrast", () => {
    const long = measured({}, `${link}/${"a-very-long-path/".repeat(12)}`) ?? 0;
    expect(long).toBeGreaterThan(0);
    expect(long).toBeLessThan(2);
    expect(measured({ dotsFill: solid("#767676") }) ?? 0).toBeLessThanOrEqual(3);
  });
  it("says so when nothing can read it", () => {
    expect(measured({ dotsFill: solid("#ffffff") })).toBeNull();
    expect(measured({ dotsFill: solid("#fff7d6") })).toBeNull();
  });
  it("finds light codes on dark ground, too", () => {
    expect(measured({ dotsFill: solid("#ffffff"), background: solid("#000000") })).toBeGreaterThan(2);
  });
  it("grows with the printed width and turns round without loss", () => {
    expect(distanceFor(0.24, 37, 1.5)).toBeCloseTo(distanceFor(0.12, 37, 1.5) * 2, 9);
    expect(widthFor(distanceFor(0.12, 37, 1.5), 37, 1.5)).toBeCloseTo(0.12, 9);
    expect(pixelsFor(0.12, 37, distanceFor(0.12, 37, 1.5))).toBeCloseTo(1.5, 9);
  });
  it("rounds down to two figures", () => {
    expect([3.09, 0.4789, 12.9, 126, 0, Number.NaN].map(honest)).toEqual([3, 0.47, 12, 120, 0, 0]);
  });
  it("sees fewer pixels in a photograph from further away", () => {
    const { picture, modules } = subject();
    expect(photograph(picture, modules, { pixels: 2 }).width).toBeLessThan(photograph(picture, modules, { pixels: 4 }).width);
  });
});

describe("test photographs", () => {
  it("all read for the first code", () => {
    const code = subject();
    for (const id of trialIds) expect(verdictAt(code, id, usualFor(id, 0.12), 0.12).passed, id).toBe(true);
  });
  it("get worse until they no longer read", () => {
    const code = subject();
    const hard = { far: 6, blur: 2, tilt: 85, dark: 0.01, round: 170, dirt: 0.3 };
    for (const id of trialIds) expect(verdictAt(code, id, hard[id], 0.12).passed, id).toBe(false);
  });
  it("find a change that really helps", () => {
    // Too pale to be read in the dark.
    const pale: QRDesign = { ...DEFAULT_DESIGN, dotsFill: solid("#dadada") };
    expect(verdictAt(subject(pale), "dark", 1, 0.12).passed).toBe(false);
    const remedies = finish(remediesFor(link, pale, null, "dark", 0.12, 1));
    expect(remedies.map(({ id }) => id)).toContain("contrast");
    for (const { patch } of remedies) expect(verdictAt(subject({ ...pale, ...patch }), "dark", 1, 0.12).passed).toBe(true);
    // Fewer lux are harder, and what holds the hardest stands first.
    expect(remedies.map(({ limit }) => limit)).toEqual(remedies.map(({ limit }) => limit).sort((a, b) => a - b));
  });
});

describe("templates", () => {
  it("can all be read, whatever their shapes and colours", () => {
    for (const template of TEMPLATES) {
      const { picture } = subject(applyTemplate(DEFAULT_DESIGN, template));
      expect(read(picture)?.text, template.name).toBe(link);
    }
  });
});

describe("advice", () => {
  const advice = (design: Partial<QRDesign>, width = 12) => {
    const full = { ...DEFAULT_DESIGN, ...design };
    return adviseOn(full, link, subject(full).code, width).map(({ id }) => id);
  };
  it("stays silent about a good code", () => {
    expect(advice({})).toEqual([]);
  });
  it("sees what makes trouble", () => {
    expect(advice({ dotsFill: solid("#cccccc") })).toContain("contrast-low");
    expect(advice({ quietZone: 0 })).toContain("quiet-zone");
    expect(advice({ dotsFill: solid("#ffffff"), background: solid("#000000") })).toContain("inverted");
    expect(advice({}, 1)).toContain("fine-print");
    expect(advice({ size: 128, errorCorrection: "H", quietZone: 10 })).toContain("small-export");
  });
  it("offers a way out that removes the trouble", () => {
    const design = { ...DEFAULT_DESIGN, dotsFill: solid("#dddddd"), quietZone: 1 };
    for (const { id, fix } of adviseOn(design, link, null, 12)) {
      if (fix) expect(adviseOn({ ...design, ...fix.patch }, link, null, 12).map((each) => each.id)).not.toContain(id);
    }
  });
  it("gets a logo that is too large back into its place with one press", () => {
    for (const content of [link, "https://example.com/soup", "x".repeat(300)]) {
      for (const errorCorrection of ["M", "Q", "H"] as const) {
        const design: QRDesign = { ...DEFAULT_DESIGN, errorCorrection, logo: "x", logoSize: 0.5 };
        const find = (patch: Partial<QRDesign> = {}) => {
          const next = { ...design, ...patch };
          return adviseOn(next, content, subject(next, content).code, 30).find(({ id }) => id === "logo-reserve");
        };
        const fix = find()?.fix;
        if (find()) expect(fix, `${content.slice(0, 30)} at ${errorCorrection}`).toBeTruthy();
        if (fix) expect(find(fix.patch), `${fix.label} at ${errorCorrection}`).toBeUndefined();
      }
    }
  });
  it("never offers more repair to a content that has no room for it", () => {
    const design: QRDesign = { ...DEFAULT_DESIGN, errorCorrection: "L", logo: "x", logoSize: 0.5 };
    const content = "x".repeat(2000);
    const found = adviseOn(design, content, subject(design, content).code, 60).find(({ id }) => id === "logo-reserve");
    expect(found?.fix?.patch).not.toHaveProperty("errorCorrection");
  });
});
