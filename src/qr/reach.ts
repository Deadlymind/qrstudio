import { photograph, pixelWidth, type Shot } from "./camera";
import { read, sameBytes } from "./reader";
import type { Picture } from "./raster";

/** How far away a printed code can be read, found by taking smaller and smaller photographs of it. */

/** A hand is never still: every trial is a few frames, each a little different. */
const hand: readonly (Pick<Shot, "shiftX" | "shiftY" | "roll" | "seed"> & { /** Near by, people also move to and fro. */ nearer: number })[] = [
  { shiftX: 0, shiftY: 0, roll: 1.2, seed: 1, nearer: 1 },
  { shiftX: 0.5, shiftY: 0.5, roll: -2.1, seed: 2, nearer: 0.8 },
  { shiftX: 0.25, shiftY: 0.75, roll: 3.1, seed: 3, nearer: 1.12 },
  { shiftX: 0.7, shiftY: 0.2, roll: -0.6, seed: 4, nearer: 0.65 },
  { shiftX: 0.4, shiftY: 0.1, roll: -3.4, seed: 5, nearer: 0.9 },
];
/** A phone films 30 frames a second, so two good ones out of five are plenty. */
const needed = 2;

export type Subject = {
  picture: Picture;
  /** Width of the picture in modules, quiet zone included. */
  modules: number;
  bytes: Uint8Array;
  /** Whether the pattern is lighter than its ground. Phones try both; knowing it saves half the work. */
  light: boolean;
  /** Width of a corner mark with its margin, as a share of the picture. */
  corner: number;
};

const readsAs = (photo: Picture, subject: Subject) => {
  const found = read(photo, subject.light ? "light" : "dark");
  return !!found && sameBytes(found.bytes, subject.bytes);
};

/** Whether a phone gets the right content out of this shot, and a frame that shows it. */
export function tryShot(subject: Subject, shot: Shot, moving = false): { passed: boolean; photo: Picture } {
  let good = 0;
  let shown: Picture | null = null;
  for (const [at, { nearer, ...wobble }] of hand.entries()) {
    const photo = photograph(subject.picture, subject.modules, { ...wobble, ...shot, pixels: shot.pixels * (moving ? nearer : 1) });
    const passed = readsAs(photo, subject);
    if (passed) good += 1;
    // The first frame that agrees with the outcome is the one to show.
    if (good >= needed) return { passed: true, photo: shown ?? photo };
    if (passed) shown = photo;
    if (at + 1 - good > hand.length - needed) return { passed: false, photo };
  }
  return { passed: false, photo: shown ?? photograph(subject.picture, subject.modules, shot) };
}

const finest = 1;
const coarsest = 8;
const grid = 48;
const pixelsAt = (step: number) => finest * (coarsest / finest) ** (step / grid);

/**
 * The fewest camera pixels per module that still read, or null when the code does
 * not read at all. A generator, so that a worker can stop between two shots as soon
 * as there is a newer code to measure.
 */
export function* fewestPixels(subject: Subject): Generator<void, number | null> {
  // Decoders have sizes they dislike, large codes above all; one that works is enough to start from.
  let good = -1;
  for (const step of [24, 30, 18, 36, 42]) {
    yield;
    if (!tryShot(subject, { pixels: pixelsAt(step) }).passed) continue;
    good = step;
    break;
  }
  if (good < 0) return null;
  // Less than 1.2 pixels per module cannot hold the pattern, whatever the decoder.
  let bad = 4;
  while (good - bad > 1) {
    yield;
    const middle = Math.floor((good + bad) / 2);
    if (tryShot(subject, { pixels: pixelsAt(middle) }).passed) good = middle;
    else bad = middle;
  }
  return pixelsAt(good);
}

/** Runs a measurement to its end in one go. */
export function finish<T>(work: Generator<unknown, T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/** Metres from which a code of this printed width (metres, quiet zone included) covers so many pixels per module. */
export const distanceFor = (width: number, modules: number, pixels: number): number => width / modules / (pixels * pixelWidth);
export const widthFor = (distance: number, modules: number, pixels: number): number => distance * modules * pixels * pixelWidth;
export const pixelsFor = (width: number, modules: number, distance: number): number => width / modules / (distance * pixelWidth);

/** Two figures are all this estimate is good for; it is rounded down so that it never promises too much. */
export function honest(value: number): number {
  if (!(value > 0)) return 0;
  const unit = 10 ** Math.floor(Math.log10(value) - 1 + 1e-9);
  return Number((Math.floor(value / unit + 1e-9) * unit).toPrecision(2));
}
