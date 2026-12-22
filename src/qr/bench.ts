import type { Shot } from "./camera";
import { freeLevel, levels } from "./encode";
import type { QRDesign } from "./design";
import type { Picture } from "./raster";
import { fewestPixels, honest, distanceFor, pixelsFor, tryShot, type Subject } from "./reach";
import { subjectOf } from "./subject";

/** Six hard photographs of a code: what each one does to it, and how much of that it survives. */

export const trialIds = ["far", "blur", "tilt", "dark", "round", "dirt"] as const;
export type TrialId = (typeof trialIds)[number];

export type Trial = {
  id: TrialId;
  /** From easy to hard. The slider runs over these. */
  steps: readonly number[];
  /** The step every code should survive. */
  usual: number;
  shot: (value: number) => Omit<Shot, "pixels">;
};

/** All shots but the far one are taken from near by: about five camera pixels per module, fewer when the code is large. */
const nearFor = (modules: number) => (modules < 60 ? 5 : modules < 90 ? 4 : 3);
const count = (from: number, to: number, by: number) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, at) => Number((from + at * by).toFixed(4)));

export const trials: readonly Trial[] = [
  // Metres are turned into pixels by `shotFor`, which knows how wide the code is printed.
  { id: "far", steps: [0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.2, 1.5, 1.8, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40, 50], usual: 1.2, shot: () => ({}) },
  // How wide a sharp point gets, in modules. A normal curve is 2.355 deviations wide at half its height.
  { id: "blur", steps: count(0, 2, 0.1), usual: 0.7, shot: (value) => ({ blur: value / 2.355 }) },
  { id: "tilt", steps: count(0, 85, 5), usual: 45, shot: (value) => ({ tilt: value }) },
  { id: "dark", steps: [1000, 300, 100, 50, 20, 10, 5, 3, 2, 1, 0.7, 0.5, 0.3, 0.2, 0.1, 0.05, 0.02, 0.01], usual: 1, shot: (value) => ({ lux: value }) },
  { id: "round", steps: count(0, 170, 10), usual: 70, shot: (value) => ({ wrap: value }) },
  { id: "dirt", steps: [0, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.1, 0.12, 0.15, 0.2, 0.25, 0.3], usual: 0.04, shot: (value) => ({ dirt: value }) },
];
export const trialOf = (id: TrialId): Trial => trials.find((trial) => trial.id === id) ?? trials[0];

/** The usual distance is ten times the printed width, the rule most printers go by. */
export const usualFor = (id: TrialId, width: number): number => (id === "far" ? honest(width * 10) : trialOf(id).usual);

/** `width` is the printed width in metres. */
export function shotFor(id: TrialId, value: number, subject: Subject, width: number): Shot {
  // Nearer than eight pixels per module nothing gets better, only slower.
  if (id === "far") return { pixels: Math.min(8, pixelsFor(width, subject.modules, value)) };
  return { pixels: nearFor(subject.modules), clean: subject.corner, ...trialOf(id).shot(value) };
}

/** The hardest step that still reads. `usualPassed` is what the usual shot has shown already. */
export function* limitOf(subject: Subject, id: TrialId, width: number, usualPassed: boolean): Generator<void, number | null> {
  if (id === "far") {
    const pixels: number | null = yield* fewestPixels(subject);
    return pixels === null ? null : honest(distanceFor(width, subject.modules, pixels));
  }
  const { steps } = trialOf(id);
  const holds = (step: number) => verdictAt(subject, id, steps[step], width).passed;
  const usual = steps.indexOf(trialOf(id).usual);
  let good = usualPassed ? usual : 0;
  let bad = usualPassed ? steps.length : usual;
  yield;
  if (!usualPassed && !holds(0)) return null;
  while (bad - good > 1) {
    yield;
    const middle = Math.floor((good + bad) / 2);
    if (holds(middle)) good = middle;
    else bad = middle;
  }
  return steps[good];
}

export function verdictAt(subject: Subject, id: TrialId, value: number, width: number): { passed: boolean; photo: Picture } {
  return tryShot(subject, shotFor(id, value, subject, width), id !== "far");
}

/* ---------------------------- what to change ---------------------------- */

export type RemedyId = "quiet" | "free-level" | "level" | "contrast" | "square" | "logo-smaller" | "logo-off" | "coarser" | "all";
export type Remedy = { id: RemedyId; patch: Partial<QRDesign>; /** What it holds afterwards. */ limit: number };

/** Changes worth trying, the ones that cost the design least first. */
export function candidates(content: string, design: QRDesign, id: TrialId): Omit<Remedy, "limit">[] {
  const list: Omit<Remedy, "limit">[] = [];
  const at = levels.indexOf(design.errorCorrection);
  const free = freeLevel(content, design.errorCorrection);
  if (design.quietZone < 4) list.push({ id: "quiet", patch: { quietZone: 4 } });
  if (free !== design.errorCorrection) list.push({ id: "free-level", patch: { errorCorrection: free } });
  if (design.logo && design.logoSize > 0.2) list.push({ id: "logo-smaller", patch: { logoSize: 0.2 } });
  // More repair makes a finer code: good against dirt, bad from far away.
  if (id !== "far") for (const level of levels.slice(at + 1).reverse().slice(0, 2)) if (level !== free) list.push({ id: "level", patch: { errorCorrection: level } });
  if (id === "far" && at > 0 && !design.logo) list.push({ id: "coarser", patch: { errorCorrection: "L" } });
  const shapes: Partial<QRDesign> = { dotsType: "square", cornersSquareType: "square", cornersDotType: "square" };
  if (design.dotsType !== "square" || design.cornersSquareType !== "square" || design.cornersDotType !== "square") list.push({ id: "square", patch: shapes });
  const contrast: Partial<QRDesign> = {
    dotsFill: { ...design.dotsFill, mode: "solid", color: "#000000" },
    cornersMatchDots: true,
    background: { ...design.background, mode: "solid", color: "#ffffff" },
    transparentBackground: false,
  };
  list.push({ id: "contrast", patch: contrast });
  if (design.logo) list.push({ id: "logo-off", patch: { logo: null } });
  list.push({ id: "all", patch: { ...shapes, ...contrast, quietZone: 4, logo: null, ...(id === "far" ? { errorCorrection: "L" as const } : {}) } });
  return list;
}

const harder = (id: TrialId, a: number, b: number) => (id === "dark" ? a < b : a > b);

/**
 * Tries the changes on the bench and returns those that really pass. Stops at the
 * second one: that is enough to choose from.
 */
export function* remediesFor(content: string, design: QRDesign, logo: Picture | null, id: TrialId, width: number, value: number): Generator<void, Remedy[]> {
  const found: Remedy[] = [];
  for (const candidate of candidates(content, design, id)) {
    if (candidate.id === "all" && found.length) break;
    const subject = subjectOf(content, { ...design, ...candidate.patch }, candidate.patch.logo === null ? null : logo);
    if (!subject) continue;
    yield;
    if (!verdictAt(subject, id, value, width).passed) continue;
    const usual = usualFor(id, width);
    const usualPassed = value === usual || verdictAt(subject, id, usual, width).passed;
    const limit: number | null = yield* limitOf(subject, id, width, usualPassed);
    found.push({ ...candidate, limit: limit === null || harder(id, value, limit) ? value : limit });
    if (found.length === 2) break;
  }
  return found;
}
