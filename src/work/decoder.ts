"use client";
import type { Job, News } from "./jobs";

/**
 * The page's side of the decoder. Each kind of question has its lane; a new question
 * in a lane replaces the one before. Without workers the same work is done on the page,
 * one photograph at a time.
 */
type Answer = { lane: string; ticket: number; news: News };

let worker: Worker | null | undefined;
let count = 0;
const listeners = new Map<string, { ticket: number; hear: (news: News) => void }>();

const deliver = ({ lane, ticket, news }: Answer) => {
  const entry = listeners.get(lane);
  if (entry?.ticket === ticket) entry.hear(news);
};

function start(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL("./decoder.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<Answer>) => deliver(event.data);
    // A worker that cannot even load is given up for good; what was asked is asked again here.
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      for (const [lane, { ticket }] of listeners) {
        const job = open.get(lane);
        if (job) void here(lane, ticket, job);
      }
    };
  } catch {
    worker = null;
  }
  return worker;
}

const open = new Map<string, Job>();

async function here(lane: string, ticket: number, job: Job): Promise<void> {
  const { perform } = await import("./jobs");
  const alive = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    return listeners.get(lane)?.ticket === ticket;
  };
  // What fails here ends as it does in the worker: without a result, but not without an answer.
  await perform(job, (news) => deliver({ lane, ticket, news }), alive).catch(() => deliver({ lane, ticket, news: { kind: "done" } }));
}

/** Asks the decoder; the returned function takes the question back. */
export function ask(lane: string, job: Job, hear: (news: News) => void): () => void {
  count += 1;
  const ticket = count;
  listeners.set(lane, { ticket, hear });
  open.set(lane, job);
  const target = start();
  if (target) target.postMessage({ lane, ticket, job });
  else void here(lane, ticket, job);
  return () => {
    if (listeners.get(lane)?.ticket !== ticket) return;
    listeners.delete(lane);
    open.delete(lane);
    worker?.postMessage({ lane, ticket: ticket + 0.5, job: null });
  };
}
