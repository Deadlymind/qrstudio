"use client";
import { useSyncExternalStore } from "react";
import { fromClassic, readKey, writeKey } from "@/kit";
import { joined, newestFirst, readList, stampOf, type SavedDesign } from "./shelf";

/*
 * Designs kept under a name, in this browser only. The classic design of the app has a list of its own at
 * the same address. What is new or changed there is taken over; only the button that clears everything writes to it.
 */
const classicKey = "qrstudio:designs:v1";
/** Ours lies in the database, beside the draft: localStorage is small, and the classic list needs its room there. */
const place = "designs";
/** Other tabs hear of a change through this small entry in localStorage. */
const signal = "qrstudio:designs:changed";

export class StorageFullError extends Error {}

const none: readonly SavedDesign[] = [];
let shown = none;
const listeners = new Set<() => void>();
function show(list: readonly SavedDesign[]) {
  shown = list;
  for (const listener of listeners) listener();
}

const classicText = (): string | null => {
  try {
    return localStorage.getItem(classicKey);
  } catch {
    return null;
  }
};
const parsed = (text: string | null): unknown => {
  try {
    return JSON.parse(text ?? "[]");
  } catch {
    return [];
  }
};

async function write(entries: readonly unknown[]): Promise<void> {
  try {
    await writeKey(place, entries.length ? entries : undefined);
  } catch (error) {
    throw error instanceof DOMException && /quota/i.test(error.name) ? new StorageFullError() : error;
  }
  try {
    localStorage.setItem(signal, String(Date.now()));
  } catch {
    // Without it another tab sees the change when it is opened again.
  }
}

let queue: Promise<unknown> = Promise.resolve();
/** One after the other. */
function inTurn(work: () => Promise<void>): Promise<void> {
  const turn = queue.then(work);
  queue = turn.catch(() => undefined);
  return turn;
}

/**
 * Takes over what the classic design has saved since the last time, then makes the change, if there is one.
 * Both work on what lies in the store, because another tab may have written there.
 */
const update = (change?: (now: readonly SavedDesign[]) => readonly SavedDesign[]): Promise<void> =>
  inTurn(async () => {
    const theirs = readList(parsed(classicText())).list;
    let stored: ReturnType<typeof readList>;
    try {
      stored = readList(await readKey(place));
    } catch (error) {
      // No database in this browser. What the classic design has can still be opened.
      show(theirs);
      throw error;
    }
    const { news, taken } = fromClassic(place, theirs, stampOf);
    const ours = new Set(fromClassic(place, stored.list, stampOf).news);
    const all = joined(stored.list, news, (design) => ours.has(design));
    const next = change ? [...change(all)].sort(newestFirst) : all;
    try {
      if (change || news.length) {
        await write([...next, ...stored.strange]);
        taken();
      }
      show(next);
    } catch (error) {
      show(all);
      throw error;
    }
  });

export const keepDesign = (design: SavedDesign): Promise<void> => update((now) => [design, ...now.filter(({ id }) => id !== design.id)]);
export const dropDesign = (id: string): Promise<void> => update((now) => now.filter((entry) => entry.id !== id));

const refresh = () => void update().catch(() => undefined);
const heard = ({ key }: StorageEvent) => {
  if (key === signal || key === classicKey || key === null) refresh();
};
const listen = (listener: () => void) => {
  if (!listeners.size) {
    window.addEventListener("storage", heard);
    refresh();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", heard);
  };
};
export const useSavedDesigns = (): readonly SavedDesign[] => useSyncExternalStore(listen, () => shown, () => none);

/** The lists of both designs, as they are stored. */
export type Shelves = { own: unknown; classic: string | null };
export const readShelves = async (): Promise<Shelves> => ({ own: await readKey(place).catch(() => undefined), classic: classicText() });
/** How many designs there are in both together. One that came from the classic design is the same one. */
export const countOn = ({ own, classic }: Shelves): number => {
  const all = [own, parsed(classic)].flatMap((list): unknown[] => (Array.isArray(list) ? list : []));
  return new Set(all.map((entry) => (entry as { id?: unknown } | null)?.id ?? entry)).size;
};
/** Puts both lists back. */
export const setShelves = ({ own, classic }: Shelves): Promise<void> =>
  inTurn(async () => {
    if (classic === null) localStorage.removeItem(classicKey);
    else localStorage.setItem(classicKey, classic);
    await write(Array.isArray(own) ? own : []);
    show(readList(own).list);
  });
export const clearShelves = (): Promise<void> => setShelves({ own: undefined, classic: null });
