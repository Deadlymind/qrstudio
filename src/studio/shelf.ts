import { isContentType, readContent, type ContentType, type ContentValues } from "@/qr/content";
import { readDesign, type QRDesign } from "@/qr/design";

/** A design kept under a name. The classic design of the app stores the same fields, and a small picture. */
export type SavedDesign = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  contentType: ContentType;
  content: ContentValues;
  design: QRDesign;
};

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

/** The designs in a stored list, and beside them what this version cannot read: it stays there for one that can. */
export function readList(all: unknown): { list: SavedDesign[]; strange: unknown[] } {
  const entries = (Array.isArray(all) ? all : []).map((stored: unknown) => ({ stored, entry: read(stored) }));
  return {
    list: entries.flatMap(({ entry }) => entry ?? []).sort(newestFirst),
    strange: entries.flatMap(({ stored, entry }) => (entry || !stored ? [] : [stored])),
  };
}

const newId = (): string => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

/** Something to keep: a design of its own, or the next version of one there is. */
export function versionOf(kept: Pick<SavedDesign, "name" | "contentType" | "content" | "design">, before?: SavedDesign): SavedDesign {
  const now = Date.now();
  const { name, contentType, content, design } = kept;
  return { id: before?.id ?? newId(), name, createdAt: before?.createdAt ?? now, updatedAt: now, contentType, content, design };
}

/** Another text for every version of a design: both designs of the app note the time of every change. */
export const stampOf = ({ id, updatedAt }: SavedDesign): string => `${id} ${updatedAt}`;

/**
 * The own list with the news from the classic design. A newer version takes the place of the one that
 * came from there before. When somebody has gone on with that one here, both stay.
 */
export function joined(own: readonly SavedDesign[], news: readonly SavedDesign[], changedHere: (design: SavedDesign) => boolean): SavedDesign[] {
  const list = [...own];
  for (const design of news) {
    const at = list.findIndex(({ id }) => id === design.id);
    if (at < 0) list.push(design);
    else if (changedHere(list[at])) list.push({ ...design, id: newId() });
    else list[at] = design;
  }
  return list.sort(newestFirst);
}
