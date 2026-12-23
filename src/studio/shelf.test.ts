import { describe, expect, it } from "vitest";
import { DEFAULT_DESIGN } from "@/qr/design";
import { joined, readList, stampOf, versionOf, type SavedDesign } from "./shelf";

const saved = (id: string, at: number, patch: Partial<SavedDesign> = {}): SavedDesign => ({ id, name: id, createdAt: at, updatedAt: at, contentType: "url", content: { url: "example.com" }, design: DEFAULT_DESIGN, ...patch });
const names = (list: readonly SavedDesign[]) => list.map(({ name }) => name);

describe("the list of saved designs", () => {
  it("is read from what the first version stored, the newest first", () => {
    const stored = [
      { id: "a", name: "Door", createdAt: 1, updatedAt: 5, contentType: "url", content: { url: "example.com" }, design: { size: 512 }, thumbnail: "data:image/png;base64,AA" },
      { id: "b", name: " ", createdAt: 2, updatedAt: "yesterday", contentType: "wifi", content: { ssid: "Guests" }, design: {} },
    ];
    const { list, strange } = readList(stored);
    expect(list).toMatchObject([
      { id: "b", name: "", updatedAt: 0, content: { ssid: "Guests", security: "WPA" } },
      { id: "a", name: "Door", updatedAt: 5, design: { ...DEFAULT_DESIGN, size: 512 } },
    ]);
    expect(list[1]).not.toHaveProperty("thumbnail");
    expect(strange).toEqual([]);
  });

  it("sets aside what this version does not know, and takes nothing that is no list", () => {
    const later = { id: "c", contentType: "scent", content: {} };
    expect(readList([later, null, saved("a", 1)])).toMatchObject({ list: [{ id: "a" }], strange: [later] });
    for (const wrong of [undefined, null, "[]", 7, { id: "a" }]) expect(readList(wrong)).toEqual({ list: [], strange: [] });
  });
});

describe("news from the classic design", () => {
  const door = saved("door", 1);
  const never = () => false;
  it("joins the own list in its place", () => {
    expect(names(joined([saved("new", 9), door], [saved("shop", 5)], never))).toEqual(["new", "shop", "door"]);
    expect(joined([], [], never)).toEqual([]);
  });
  it("replaces the version that came from there before", () => {
    const next = { ...door, name: "Back door", updatedAt: 7 };
    expect(joined([door], [next], never)).toEqual([next]);
  });
  it("stays beside a design that somebody has gone on with here", () => {
    const mine = versionOf({ ...door, name: "My door" }, door);
    expect(stampOf(mine)).not.toBe(stampOf(door));
    const list = joined([mine], [{ ...door, name: "Their door", updatedAt: 7 }], ({ updatedAt }) => updatedAt !== door.updatedAt);
    expect(names(list).sort()).toEqual(["My door", "Their door"]);
    expect(new Set(list.map(({ id }) => id)).size).toBe(2);
  });
});
