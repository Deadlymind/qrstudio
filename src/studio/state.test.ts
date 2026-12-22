import { describe, expect, it } from "vitest";
import { defaultPiece } from "@/print/pieces";
import { DEFAULT_DESIGN } from "@/qr/design";
import { newDoc, readDoc, show, typeAnything, typedIn, widths } from "./state";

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

describe("a stored draft", () => {
  it("comes back as it was", () => {
    const doc = { ...typeAnything(newDoc(), "example.com"), width: 250, piece: { ...defaultPiece, headline: "Soup", kind: "tent" as const }, saved: { id: "1", name: "Soup" } };
    expect(readDoc(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });
  it("is mended when parts of it are missing or make no sense", () => {
    expect(readDoc(undefined)).toEqual(newDoc());
    expect(readDoc({ type: "hologram", width: -5, contents: { url: 7 }, piece: { paper: "A0", sticker: 9999 }, saved: { id: 3 } })).toEqual({ ...newDoc(), width: widths.min, piece: { ...defaultPiece, sticker: 150 } });
  });
});
