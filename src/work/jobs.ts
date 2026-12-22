import { limitOf, remediesFor, verdictAt } from "@/qr/bench";
import type { QRDesign } from "@/qr/design";
import type { Picture } from "@/qr/raster";
import { fewestPixels, readsAtOnce, tryShot } from "@/qr/reach";
import { read } from "@/qr/reader";
import { subjectOf } from "@/qr/subject";
import { trialIds, usualFor, type Remedy, type TrialId } from "@/qr/trials";
import { walk } from "./steps";

/** What the decoder is asked to do, in words that can cross into a worker. */

/** A design without its logo's data address; the logo travels as pixels. */
export type Work = { content: string; design: QRDesign; logo: Picture | null };

export type Job =
  | ({ kind: "measure" } & Work)
  | ({ kind: "bench"; width: number } & Work)
  | ({ kind: "shot"; id: TrialId; value: number; width: number } & Work)
  | ({ kind: "remedies"; id: TrialId; value: number; width: number } & Work)
  | { kind: "check"; contents: string[]; design: QRDesign; logo: Picture | null }
  | { kind: "read"; pictures: Picture[] };

export type News =
  | { kind: "measured"; pixels: number | null; modules: number }
  | { kind: "verdict"; id: TrialId; usual: number; passed: boolean; photo: Picture }
  | { kind: "limit"; id: TrialId; limit: number | null }
  | { kind: "shot"; id: TrialId; value: number; passed: boolean; photo: Picture }
  | { kind: "remedies"; id: TrialId; remedies: Remedy[] }
  | { kind: "checked"; at: number; good: boolean }
  | { kind: "found"; text: string | null }
  | { kind: "done" };

/**
 * Does a job and tells about each result as it comes. `alive` is asked between
 * any two photographs; when it says no, there is a newer job and this one stops.
 */
export async function perform(job: Job, tell: (news: News) => void, alive: () => Promise<boolean>): Promise<void> {
  if (job.kind === "read") {
    for (const picture of job.pictures) {
      if (!(await alive())) return;
      const found = read(picture);
      if (found) return tell({ kind: "found", text: found.text });
    }
    return tell({ kind: "found", text: null });
  }
  if (job.kind === "check") {
    for (const [at, content] of job.contents.entries()) {
      if (!(await alive())) return;
      const subject = subjectOf(content, job.design, job.logo);
      // Nearly all of them read at once, and there may be thousands. The size a decoder likes differs from code to code; a phone finds it by moving.
      tell({ kind: "checked", at, good: !!subject && (readsAtOnce(subject, 3) || [4, 5, 3, 2.4].some((pixels) => tryShot(subject, { pixels }).passed)) });
    }
    return tell({ kind: "done" });
  }

  const subject = subjectOf(job.content, job.design, job.logo);
  if (!subject) return tell({ kind: "done" });
  if (job.kind === "measure") {
    const pixels = await walk(fewestPixels(subject), alive);
    if (pixels !== undefined) tell({ kind: "measured", pixels, modules: subject.modules });
    return;
  }
  if (job.kind === "shot") {
    const { passed, photo } = verdictAt(subject, job.id, job.value, job.width);
    return tell({ kind: "shot", id: job.id, value: job.value, passed, photo });
  }
  if (job.kind === "remedies") {
    const remedies = await walk(remediesFor(job.content, job.design, job.logo, job.id, job.width, job.value), alive);
    if (remedies) tell({ kind: "remedies", id: job.id, remedies });
    return;
  }
  const passed = {} as Record<TrialId, boolean>;
  for (const id of trialIds) {
    if (!(await alive())) return;
    const usual = usualFor(id, job.width);
    const verdict = verdictAt(subject, id, usual, job.width);
    passed[id] = verdict.passed;
    tell({ kind: "verdict", id, usual, ...verdict });
  }
  for (const id of trialIds) {
    const limit = await walk(limitOf(subject, id, job.width, passed[id]), alive);
    if (limit === undefined) return;
    tell({ kind: "limit", id, limit });
  }
  tell({ kind: "done" });
}
