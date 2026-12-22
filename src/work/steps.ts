/**
 * Long work is written as a generator that rests after every step, so that whoever runs
 * it can stop there, or let the page breathe.
 */

/** Runs it to its end in one go. */
export function finish<T>(work: Generator<unknown, T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/** Runs it for as long as `alive` says yes, which is asked before each step. */
export async function walk<T>(work: Generator<unknown, T>, alive: () => Promise<boolean>): Promise<T | undefined> {
  for (;;) {
    if (!(await alive())) return undefined;
    const step = work.next();
    if (step.done) return step.value;
  }
}
