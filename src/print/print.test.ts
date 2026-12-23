import { describe, expect, it } from "vitest";
import { contrast } from "@/qr/colour";
import { applyTemplate, DEFAULT_DESIGN, solid, TEMPLATES, type QRDesign } from "@/qr/design";
import { encode, type Code } from "@/qr/encode";
import { box, follow, type Outline } from "@/qr/outline";
import { buildScene } from "@/qr/scene";
import { finish } from "@/work/steps";
import { contours, inkOf } from "./contours";
import { fitText, joinPieces, piecesOf } from "./fit";
import { pageToSvg } from "./page";
import { coloursOf, defaultPiece, flap, layOut, papers, planSheet, printedWidth, stickerPages, type Piece, type Setter } from "./pieces";

const scene = buildScene(encode("https://example.com/soup", "M") as Code, DEFAULT_DESIGN);
/** Letters that are all boxes, six tenths of their height wide. */
const set: Setter = (text) => ({ width: text.length * 0.6, outline: box(0, -0.7, Math.max(0.1, text.length * 0.6), 0.7) });
const words = { headline: "Soup of the day", line: "Point your phone at it", address: "example.com/soup", rtl: false };
const sheet = (piece: Partial<Piece>, said = words) => layOut({ ...defaultPiece, ...piece }, scene, DEFAULT_DESIGN, said, set);

const bounds = (outline: Outline) => {
  const out = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  const see = (x: number, y: number) => Object.assign(out, { left: Math.min(out.left, x), top: Math.min(out.top, y), right: Math.max(out.right, x), bottom: Math.max(out.bottom, y) });
  follow(outline, { move: see, line: see, round: (_cx, _cy, x, y) => see(x, y), close: () => undefined });
  return out;
};

describe("words", () => {
  const widthOf = (line: string) => line.length * 0.6;
  it("get as large as the box allows and break where it helps", () => {
    const one = fitText("Soup", { width: 100, height: 100, lines: 3, leading: 1 }, widthOf);
    expect(one.lines).toEqual(["Soup"]);
    expect(one.size).toBeCloseTo(100 / 2.4, 5);
    const many = fitText("Free Wi-Fi for everyone", { width: 100, height: 100, lines: 3, leading: 1 }, widthOf);
    expect(many.lines).toEqual(["Free", "Wi-Fi for", "everyone"]);
    expect(Math.max(...many.lines.map(widthOf)) * many.size).toBeLessThanOrEqual(100.001);
  });
  it("keep the line breaks of their writer", () => {
    expect(fitText("One\n two three ", { width: 100, height: 100, lines: 1, leading: 1 }, widthOf).lines).toEqual(["One", "two three"]);
  });
  it("vanish when there are none", () => {
    expect(fitText("  ", { width: 100, height: 100, lines: 2, leading: 1 }, widthOf)).toEqual({ lines: [], size: 0 });
  });
  it("stay together where the space between them holds them", () => {
    expect(piecesOf("Désaccordé\u202f?")).toEqual(["Désaccordé\u202f?"]);
    expect(piecesOf("Chèvre\u00a0: oui")).toEqual(["Chèvre\u00a0:", "oui"]);
  });
  it("can be broken in scripts without spaces, and put together again", () => {
    const text = "本日のスープはこちら。";
    const pieces = piecesOf(text);
    expect(pieces.length).toBeGreaterThan(2);
    expect(joinPieces(pieces)).toBe(text);
    expect(joinPieces(piecesOf("Soup of  the day"))).toBe("Soup of the day");
  });
});

describe("letters", () => {
  it("become outlines with holes", () => {
    // An "o": a filled square with a smaller empty one in it.
    const size = 12;
    const cover = Float32Array.from({ length: size * size }, (_, at) => {
      const [x, y] = [at % size, Math.floor(at / size)];
      return x >= 1 && y >= 1 && x < 11 && y < 11 && !(x >= 4 && y >= 4 && x < 8 && y < 8) ? 1 : 0;
    });
    const outline = contours(cover, size, size);
    let shapes = 0;
    follow(outline, { move: () => (shapes += 1), line: () => undefined, round: () => undefined, close: () => undefined });
    expect(shapes).toBe(2);
    const { left, top, right, bottom } = bounds(outline);
    expect([left, top, right, bottom].map(Math.round)).toEqual([1, 1, 11, 11]);
  });
  it("turn emoji into a drawing in one colour instead of a blob", () => {
    // A yellow face with one dark eye, and beside it a black box that stands for a letter.
    const [width, height] = [80, 40];
    const data = new Uint8ClampedArray(width * height * 4);
    const put = (x: number, y: number, colour: number[]) => data.set([...colour, 255], (y * width + x) * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (Math.hypot(x - 19.5, y - 19.5) < 16) put(x, y, Math.hypot(x - 19.5, y - 19.5) < 4 ? [47, 47, 47] : [252, 194, 27]);
        if (x >= 50 && x < 70 && y >= 5 && y < 35) put(x, y, [0, 0, 0]);
      }
    }
    const ink = inkOf(data, width, height, 3);
    const at = (x: number, y: number) => ink[y * width + x];
    expect([at(4, 19), at(12, 19), at(19, 19)], "edge, face and eye").toEqual([1, 0, 1]);
    expect(at(60, 20), "letters stay solid").toBe(1);
    let shapes = 0;
    follow(contours(ink, width, height), { move: () => (shapes += 1), line: () => undefined, round: () => undefined, close: () => undefined });
    expect(shapes, "outside and inside of the edge, the eye, the letter").toBe(4);
  });
});

describe("sheets", () => {
  it("keep everything on the paper", () => {
    for (const kind of ["poster", "tent", "stickers"] as const) {
      for (const paper of ["A3", "A4", "A5", "Letter"] as const) {
        for (const code of [40, 90, 120, 210]) {
          const [page] = sheet({ kind, paper, code });
          expect({ width: page.width, height: page.height }).toEqual(papers[paper]);
          for (const item of page.items) {
            const at = item.kind === "code" ? { left: item.x, top: item.y, right: item.x + item.size, bottom: item.y + item.size } : item.kind === "line" ? { left: item.x1, top: item.y1, right: item.x2, bottom: item.y2 } : bounds(item.outline);
            expect(at.left, `${kind} ${paper} ${code}`).toBeGreaterThanOrEqual(-0.01);
            expect(at.top, `${kind} ${paper} ${code}`).toBeGreaterThanOrEqual(-0.01);
            expect(at.right, `${kind} ${paper} ${code}`).toBeLessThanOrEqual(page.width + 0.01);
            expect(at.bottom, `${kind} ${paper} ${code}`).toBeLessThanOrEqual(page.height + 0.01);
          }
        }
      }
    }
  });

  it("have a poster whose words never run into the code", () => {
    for (const code of [40, 90, 120, 160, 210]) {
      const [page] = sheet({ code }, { ...words, headline: "The soup of the day is leek again and nobody is surprised" });
      const picture = page.items.find((item) => item.kind === "code");
      if (picture?.kind !== "code") throw new Error("no code");
      for (const item of page.items.slice(1)) {
        if (item.kind !== "shape") continue;
        const { left, right, top, bottom } = bounds(item.outline);
        const apart = right <= picture.x + 0.01 || left >= picture.x + picture.size - 0.01 || bottom <= picture.y + 0.01 || top >= picture.y + picture.size - 0.01;
        expect(apart, `code ${code}`).toBe(true);
      }
      expect(printedWidth({ ...defaultPiece, code }, scene)).toBeCloseTo(picture.size, 5);
    }
  });

  it("have a tent with one side upside down", () => {
    const [page] = sheet({ kind: "tent" });
    const codes = page.items.filter((item) => item.kind === "code");
    expect(codes.map((code) => !!code.turned)).toEqual([true, false]);
    const side = (297 - flap) / 3;
    // Folded, the two codes lie back to back: mirrored at the ridge between the faces.
    expect(codes[0].x).toBeCloseTo(210 - codes[1].x - codes[1].size, 5);
    expect(codes[0].y - flap).toBeCloseTo(flap + side * 2 - codes[1].y - codes[1].size, 5);
  });

  it("put as many stickers on a sheet as fit", () => {
    const plan = planSheet({ ...defaultPiece, kind: "stickers", sticker: 50, gap: 4 });
    expect([plan.columns, plan.rows]).toEqual([3, 5]);
    expect(sheet({ kind: "stickers" })[0].items.filter(({ kind }) => kind === "code")).toHaveLength(15);
    const many = Array.from({ length: 32 }, (_, at) => ({ scene, words: `Tree ${at}` }));
    const pages = finish(stickerPages({ ...defaultPiece, kind: "stickers", stickerWords: true }, DEFAULT_DESIGN, many, set, false));
    const { perPage } = planSheet({ ...defaultPiece, kind: "stickers", stickerWords: true });
    expect(pages).toHaveLength(Math.ceil(32 / perPage));
  });

  it("carry a see-through code on every paper", () => {
    for (const color of ["#000000", "#ffffff", "#ffd22e", "#1e3a8a", "#888888"]) {
      const design: QRDesign = { ...DEFAULT_DESIGN, dotsFill: solid(color), transparentBackground: true };
      const bare = buildScene(encode("https://example.com/soup", "M") as Code, design);
      for (const kind of ["poster", "tent", "stickers"] as const) {
        for (const look of ["yellow", "white", "ink", "own"] as const) {
          for (const shape of ["square", "round"] as const) {
            const { items } = layOut({ ...defaultPiece, kind, look, shape, code: 120 }, bare, design, words, set)[0];
            const at = items.findIndex((item) => item.kind === "code");
            const code = items[at];
            const paper = items.slice(0, at).findLast((item) => item.kind === "shape" && bounds(item.outline).right - bounds(item.outline).left >= 49);
            if (code.kind !== "code" || paper?.kind !== "shape") throw new Error("no code");
            expect(contrast(color, code.scene.ground?.color ?? paper.colour), `${color} on ${look}, ${kind}, ${shape}`).toBeGreaterThanOrEqual(4);
          }
        }
      }
    }
    // Where the paper carries the code, nothing is put between them.
    const see = { ...DEFAULT_DESIGN, transparentBackground: true };
    const [poster] = layOut({ ...defaultPiece, look: "yellow" }, buildScene(encode("x", "M") as Code, see), see, words, set);
    expect(poster.items.find((item) => item.kind === "code")).toMatchObject({ scene: { ground: null } });
  });

  it("keep the corners of every code inside its round sticker", () => {
    // A row with a short link may stand above one with a long one: 21 squares wide, then 57.
    const many = ["a", "https://example.com/".padEnd(200, "x")].map((content) => ({ scene: buildScene(encode(content, "M") as Code, DEFAULT_DESIGN), words: "" }));
    const piece: Piece = { ...defaultPiece, kind: "stickers", shape: "round" };
    const [page] = finish(stickerPages(piece, DEFAULT_DESIGN, many, set, false));
    const codes = page.items.filter((item) => item.kind === "code");
    expect(codes.map((item) => item.scene.size)).toEqual([29, 65]);
    for (const { scene: made, size } of codes) {
      const corner = ((made.size - made.quiet * 2) / made.size) * size * Math.SQRT1_2;
      expect(corner).toBeLessThan(piece.sticker / 2 - 1);
      // And they are all printed equally large.
      expect(((made.size - made.quiet * 2) / made.size) * size).toBeCloseTo(32, 5);
    }
  });

  it("borrow colours from the code only where the words stay readable", () => {
    expect(coloursOf("own", DEFAULT_DESIGN)).toEqual({ ground: "#000000", text: "#ffffff" });
    const noir = applyTemplate(DEFAULT_DESIGN, TEMPLATES.find(({ id }) => id === "noir") ?? TEMPLATES[0]);
    expect(coloursOf("own", noir)).toEqual({ ground: "#fafafa", text: "#0a0a0a" });
    expect(coloursOf("own", { ...DEFAULT_DESIGN, dotsFill: { ...DEFAULT_DESIGN.dotsFill, color: "#999999" }, background: { ...DEFAULT_DESIGN.background, color: "#aaaaaa" } }).text).toBe("#16130b");
  });

  it("become an SVG in millimetres that holds a repeated code once", () => {
    const svg = pageToSvg(sheet({ kind: "stickers" })[0], 'Soup & "bread"');
    expect(svg).toContain('width="210mm" height="297mm"');
    expect(svg).toContain("<title>Soup &#38; &#34;bread&#34;</title>");
    expect(svg.split("<g id=").length - 1).toBe(1);
    expect(svg.split("<use ").length - 1).toBe(15);
    // Older drawing programs know only this way to point at something.
    expect(svg).toContain('xmlns:xlink="http://www.w3.org/1999/xlink"');
    expect(svg.split('<use xlink:href="#p1"').length - 1).toBe(15);
  });
});
