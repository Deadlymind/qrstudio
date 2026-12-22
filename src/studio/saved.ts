"use client";
import { useSyncExternalStore } from "react";
import { isContentType, readContent, type ContentType, type ContentValues } from "@/qr/content";
import { readDesign, type QRDesign } from "@/qr/design";

/**
 * Designs kept under a name, in this browser only. The place and the shape are those
 * of the first version of the app, so what people saved back then still opens.
 */
export type SavedDesign = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  contentType: ContentType;
  content: ContentValues;
  design: QRDesign;
};

const key = "qrstudio:designs:v1";
const listeners = new Set<() => void>();
const none: readonly SavedDesign[] = [];

export class StorageFullError extends Error {}

function read(entry: unknown): SavedDesign | null {
  if (!entry || typeof entry !== "object") return null;
  const { id, name, createdAt, updatedAt, contentType, content, design } = entry as Record<string, unknown>;
  // A kind this version does not know would have nothing to show and nothing to open.
  if (typeof id !== "string" || !isContentType(contentType)) return null;
  const time = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
  return {
    id,
    name: typeof name === "string" && name.trim() ? name.slice(0, 80) : "",
    createdAt: time(createdAt),
    updatedAt: time(updatedAt),
    contentType,
    content: readContent(contentType, content),
    design: readDesign(design),
  };
}

/** In this order, so that a deleted one that comes back is where it was. */
export const newestFirst = (a: SavedDesign, b: SavedDesign): number => b.createdAt - a.createdAt;

function parse(raw: string | null): readonly SavedDesign[] {
  if (!raw) return none;
  try {
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list)
      ? list
          .map(read)
          .filter((entry) => entry !== null)
          .sort(newestFirst)
      : none;
  } catch {
    return none;
  }
}

let known: string | null | undefined;
let list: readonly SavedDesign[] = none;
/** Reads the store again only when it has changed. */
function savedDesigns(): readonly SavedDesign[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return none;
  }
  if (raw !== known) {
    known = raw;
    list = parse(raw);
  }
  return list;
}

function write(next: readonly SavedDesign[]) {
  try {
    if (next.length) localStorage.setItem(key, JSON.stringify(next));
    else localStorage.removeItem(key);
  } catch (error) {
    throw error instanceof DOMException && /quota/i.test(error.name) ? new StorageFullError() : error;
  }
  for (const listener of listeners) listener();
}

export function keepDesign(design: SavedDesign): void {
  const now = savedDesigns();
  write(now.some(({ id }) => id === design.id) ? now.map((entry) => (entry.id === design.id ? design : entry)) : [design, ...now]);
}
export const dropDesign = (id: string): void => write(savedDesigns().filter((entry) => entry.id !== id));
export const dropAllDesigns = (): void => write([]);

const listen = (listener: () => void) => {
  const changed = (event: StorageEvent) => {
    if (event.key === key || event.key === null) listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", changed);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", changed);
  };
};
export const useSavedDesigns = (): readonly SavedDesign[] => useSyncExternalStore(listen, savedDesigns, () => none);

const newId = (): string => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

/** Something to keep: a design of its own, or the next version of one there is. */
export function versionOf(kept: Pick<SavedDesign, "name" | "contentType" | "content" | "design">, before?: SavedDesign): SavedDesign {
  const now = Date.now();
  const { name, contentType, content, design } = kept;
  return { id: before?.id ?? newId(), name, createdAt: before?.createdAt ?? now, updatedAt: now, contentType, content, design };
}
