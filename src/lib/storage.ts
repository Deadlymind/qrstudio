"use client";

import type { ContentType, ContentValues } from "./qr/content";
import { DEFAULT_DESIGN, type QRDesign } from "./qr/design";

export interface SavedDesign {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  contentType: ContentType;
  content: ContentValues;
  design: QRDesign;
  thumbnail: string;
}

const KEY = "qrstudio:designs:v1";
const LISTENERS = new Set<() => void>();

export class StorageFullError extends Error {
  constructor() {
    super("Browser storage is full. Delete some saved designs or use a smaller logo.");
  }
}

function isSavedDesign(x: unknown): x is SavedDesign {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return typeof o.id === "string" && typeof o.contentType === "string" && typeof o.design === "object";
}

const EMPTY: SavedDesign[] = [];
let cacheRaw: string | null | undefined;
let cacheList: SavedDesign[] = EMPTY;

/** Stable snapshot for useSyncExternalStore (re-parses only when storage changed). */
export function getDesignsSnapshot(): SavedDesign[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cacheList = parse(raw);
  }
  return cacheList;
}

export function getServerDesignsSnapshot(): SavedDesign[] {
  return EMPTY;
}

export function loadDesigns(): SavedDesign[] {
  if (typeof window === "undefined") return [];
  try {
    return parse(window.localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

function parse(raw: string | null): SavedDesign[] {
  if (!raw) return EMPTY;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSavedDesign).map((d) => ({
      ...d,
      // Merge with defaults so designs saved by older versions keep working.
      design: { ...DEFAULT_DESIGN, ...d.design },
    }));
  } catch {
    return EMPTY;
  }
}

function persist(list: SavedDesign[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch (e) {
    if (e instanceof DOMException && (e.name === "QuotaExceededError" || e.code === 22)) {
      throw new StorageFullError();
    }
    throw e;
  }
  LISTENERS.forEach((l) => l());
}

export function upsertDesign(design: SavedDesign) {
  const list = loadDesigns();
  const idx = list.findIndex((d) => d.id === design.id);
  if (idx >= 0) list[idx] = design;
  else list.unshift(design);
  persist(list);
}

export function deleteDesign(id: string) {
  persist(loadDesigns().filter((d) => d.id !== id));
}

export function clearDesigns() {
  persist([]);
}

export function subscribeDesigns(listener: () => void) {
  LISTENERS.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    LISTENERS.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
