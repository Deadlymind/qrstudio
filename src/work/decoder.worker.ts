import { perform, type Job, type News } from "./jobs";

type Order = { lane: string; ticket: number; job: Job } | { lane: string; ticket: number; job: null };

const latest = new Map<string, number>();
const page = self as unknown as { onmessage: ((event: MessageEvent<Order>) => void) | null; postMessage: (message: unknown, transfer: Transferable[]) => void };

/** Lets waiting messages in, so that a newer order can overtake the running one. */
const channel = new MessageChannel();
const waiting: (() => void)[] = [];
channel.port1.onmessage = () => waiting.shift()?.();
const breathe = () =>
  new Promise<void>((resolve) => {
    waiting.push(resolve);
    channel.port2.postMessage(0);
  });

const pixelsOf = (news: News): Transferable[] => ("photo" in news ? [news.photo.data.buffer as ArrayBuffer] : []);

page.onmessage = ({ data: { lane, ticket, job } }) => {
  latest.set(lane, ticket);
  if (!job) return;
  const alive = async () => {
    await breathe();
    return latest.get(lane) === ticket;
  };
  void perform(job, (news) => page.postMessage({ lane, ticket, news }, pixelsOf(news)), alive).catch(() => page.postMessage({ lane, ticket, news: { kind: "done" }, failed: true }, []));
};
