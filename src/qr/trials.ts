import type { Shot } from "./camera";
import type { QRDesign } from "./design";
import { honest } from "./distance";

/** Six hard photographs of a code: what each one does to it, and how hard it can get. */

export const trialIds = ["far", "blur", "tilt", "dark", "round", "dirt"] as const;
export type TrialId = (typeof trialIds)[number];

type Trial = {
  id: TrialId;
  /** From easy to hard. The slider runs over these. */
  steps: readonly number[];
  /** The step every code should survive. */
  usual: number;
  shot: (value: number) => Omit<Shot, "pixels">;
};

const count = (from: number, to: number, by: number) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, at) => Number((from + at * by).toFixed(4)));

const trials: readonly Trial[] = [
  // Metres are turned into pixels where the shot is taken, which knows how wide the code is printed.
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

export type RemedyId = "quiet" | "free-level" | "level" | "contrast" | "square" | "logo-smaller" | "logo-off" | "coarser" | "all";
/** A change to the design that passes where the design itself does not. */
export type Remedy = { id: RemedyId; patch: Partial<QRDesign>; /** What it holds afterwards. */ limit: number };
