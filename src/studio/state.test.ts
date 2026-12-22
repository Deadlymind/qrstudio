import { describe, expect, it } from "vitest";
import { defaultPiece } from "@/print/pieces";
import { DEFAULT_DESIGN } from "@/qr/design";
import { encode } from "@/qr/encode";
import { leavesReserve } from "@/qr/scene";
import { isUntouched, newDoc, readDoc, show, typeAnything, typedIn, widths, withLogo } from "./state";

const home = "https://qrstudio.deadlymind.com";

describe("the code on the page", () => {
  it("leads to the page itself until something is typed", () => {
    expect(show(newDoc(), home)).toMatchObject({ state: "own", content: home });
    expect(show(typeAnything(newDoc(), "example.com"), home)).toMatchObject({ state: "ready", content: "https://example.com" });
  });
  it("is an example while the fields of another kind are empty", () => {
    const shown = show({ ...newDoc(), type: "wifi" }, home);
    expect(shown.state).toBe("example");
    expect(shown.content).toContain("Slow but kind");
    expect(shown.scene).toBeTruthy();
  });
  it("is held back while a field is wrong or there is too much in it", () => {
    const doc = newDoc();
    expect(show({ ...doc, type: "email", contents: { ...doc.contents, email: { to: "nobody", subject: "", body: "" } } }, home)).toMatchObject({ state: "invalid", code: null, scene: null });
    expect(show({ ...doc, type: "text", contents: { ...doc.contents, text: { text: "x".repeat(1990) } }, design: { ...DEFAULT_DESIGN, errorCorrection: "H" } }, home).state).toBe("too-long");
  });
});

describe("the big field", () => {
  it("makes a link of what is one and a text of everything else", () => {
    let doc = newDoc();
    for (const [typed, type] of [["s", "text"], ["soup", "text"], ["soup.example.com", "url"], ["Look behind the bench", "text"], ["", "url"]] as const) {
      doc = typeAnything(doc, typed);
      expect([doc.type, typedIn(doc)], typed).toEqual([type, typed]);
      // The other kind keeps nothing of it, so that nobody finds half a link there later.
      expect(type === "url" ? doc.contents.text.text : doc.contents.url.url).toBe("");
    }
  });
  it("leaves the fields of other kinds alone", () => {
    const doc = newDoc();
    const wifi = { ...doc, type: "wifi" as const, contents: { ...doc.contents, wifi: { ...doc.contents.wifi, ssid: "Home" } } };
    expect(typeAnything(wifi, "example.com").contents.wifi.ssid).toBe("Home");
  });
});

describe("a new logo", () => {
  const add = (typed: string, shape: number, patch = {}) => {
    const doc = typeAnything(newDoc(), typed);
    return withLogo({ ...doc, design: { ...doc.design, ...patch } }, "x", shape, home);
  };
  it("gets as much repair as there is room for", () => {
    expect(add("", 1).errorCorrection).toBe("H");
    expect(add("example.com", 1, { errorCorrection: "L" }).errorCorrection).toBe("H");
    expect(add("Leek soup again. ".repeat(80), 1).errorCorrection).toBe("Q");
    expect(add("Leek soup again. ".repeat(110), 1, { errorCorrection: "L" }).errorCorrection).toBe("L");
  });
  it("leaves the code enough to survive a scratch, whatever its shape", () => {
    for (const typed of ["", "example.com/soup", "Leek soup again. ".repeat(20)]) {
      for (const shape of [0.4, 1, 1.6, 3]) {
        const patch = add(typed, shape);
        const { content } = show(typeAnything(newDoc(), typed), home);
        const code = encode(content, patch.errorCorrection);
        const fair = code && leavesReserve(code, { ...DEFAULT_DESIGN, ...patch });
        // A long flat logo on a small code cannot always do that; then it is as small as it gets.
        expect(fair || (shape === 3 && patch.logoSize === 0.1), `${typed.slice(0, 16)} ${shape}`).toBe(true);
        expect(patch.logoSize).toBeLessThanOrEqual(DEFAULT_DESIGN.logoSize);
      }
    }
  });
});

describe("a stored draft", () => {
  it("is only kept of something somebody would miss", () => {
    const doc = newDoc();
    expect(isUntouched(doc)).toBe(true);
    // Also when it has been read back, or typed and wiped out again.
    expect(isUntouched(readDoc(JSON.parse(JSON.stringify(doc))))).toBe(true);
    expect(isUntouched(typeAnything(typeAnything(doc, "example.com"), ""))).toBe(true);
    expect(isUntouched(typeAnything(doc, "example.com"))).toBe(false);
    expect(isUntouched({ ...doc, design: { ...doc.design, dotsType: "dots" } })).toBe(false);
    expect(isUntouched({ ...doc, contents: { ...doc.contents, wifi: { ...doc.contents.wifi, ssid: "Home" } } })).toBe(false);
  });
  it("comes back as it was", () => {
    const doc = { ...typeAnything(newDoc(), "example.com"), width: 250, piece: { ...defaultPiece, headline: "Soup", kind: "tent" as const }, saved: { id: "1", name: "Soup" } };
    expect(readDoc(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });
  it("is mended when parts of it are missing or make no sense", () => {
    expect(readDoc(undefined)).toEqual(newDoc());
    expect(readDoc({ type: "hologram", width: -5, contents: { url: 7 }, piece: { paper: "A0", sticker: 9999 }, saved: { id: 3 } })).toEqual({ ...newDoc(), width: widths.min, piece: { ...defaultPiece, sticker: 150 } });
  });
});
