import { contrast, standsOut } from "@/qr/colour";
import { solid, type QRDesign } from "@/qr/design";
import { box, circle, place, type Outline } from "@/qr/outline";
import type { Scene } from "@/qr/scene";
import { finish } from "@/work/steps";
import { fitText } from "./fit";
import type { Item, Page } from "./page";

/** Posters, table tents and sticker sheets, laid out in millimetres. */

const yellow = "#ffd22e";
const ink = "#16130b";

export type Paper = "A3" | "A4" | "A5" | "Letter";
export const papers: Record<Paper, { width: number; height: number }> = {
  A3: { width: 297, height: 420 },
  A4: { width: 210, height: 297 },
  A5: { width: 148, height: 210 },
  Letter: { width: 215.9, height: 279.4 },
};

export type PieceKind = "poster" | "tent" | "stickers";
export type Look = "yellow" | "white" | "ink" | "own";
export type StickerShape = "square" | "round";

export type Piece = {
  kind: PieceKind;
  paper: Paper;
  look: Look;
  /** Null means the words the app suggests for this kind of content. */
  headline: string | null;
  line: string | null;
  /** Prints what the code holds, for people without a phone at hand. */
  address: boolean;
  /** Width of the code on a poster in millimetres, quiet zone included. */
  code: number;
  sticker: number;
  shape: StickerShape;
  gap: number;
  cutLines: boolean;
  /** Prints the line under each sticker's code. */
  stickerWords: boolean;
};

export const defaultPiece: Piece = {
  kind: "poster",
  paper: "A4",
  look: "yellow",
  headline: null,
  line: null,
  address: true,
  code: 210,
  sticker: 50,
  shape: "square",
  gap: 4,
  cutLines: true,
  stickerWords: false,
};

/** Letters as outlines: a line of text at a font size of 1, standing on y = 0. */
export type Letters = { readonly outline: Outline; readonly width: number };
export type Setter = (text: string, weight: 500 | 900) => Letters;

export type Words = { headline: string; line: string; address: string; /** Whether the words run from right to left. */ rtl: boolean };

const capHeight = 0.7;

type Colours = { ground: string; text: string };
const readable = (ground: string): string => (contrast(ground, "#ffffff") >= contrast(ground, ink) ? "#ffffff" : ink);

/** The colours of paper and words. "own" borrows them from the code, if they can be read. */
export function coloursOf(look: Look, design: QRDesign): Colours {
  if (look === "yellow") return { ground: yellow, text: ink };
  if (look === "ink") return { ground: ink, text: yellow };
  if (look === "white") return { ground: "#ffffff", text: ink };
  const ground = design.dotsFill.color;
  const wanted = design.transparentBackground ? "#ffffff" : design.background.color;
  return { ground, text: contrast(ground, wanted) >= 4.5 ? wanted : readable(ground) };
}

/** The first of these plain colours that carries the whole pattern; the best of them when none does it well. */
function carrying(design: QRDesign, colours: readonly string[]): string {
  const judged = colours.map((color) => {
    const { contrast: found, side } = standsOut({ ...design, transparentBackground: false, background: solid(color) });
    return { color, contrast: side === "both" ? 1 : found };
  });
  return (judged.find((each) => each.contrast >= 4) ?? judged.reduce((best, each) => (each.contrast > best.contrast ? each : best))).color;
}

/** A see-through code gets a plain ground of its own where the paper does not carry it: black on black is no code. */
function laid(scene: Scene, design: QRDesign, { ground, text }: Colours): Scene {
  if (scene.ground) return scene;
  const plain = carrying(design, [ground, text, "#ffffff", ink]);
  return plain === ground ? scene : { ...scene, ground: solid(plain) };
}

type Area = { x: number; y: number; width: number; height: number };

/** Sets lines into an area and returns how far down they reach. */
function write(
  items: Item[],
  set: Setter,
  text: string,
  area: Area,
  options: { weight: 500 | 900; colour: string; lines: number; most?: number; rtl: boolean; middle?: boolean },
): number {
  const { weight, colour, rtl, middle } = options;
  // Heavy headlines sit close; text needs air.
  const leading = weight === 900 ? 0.94 : 1.3;
  const { lines, size } = fitText(text, { width: area.width, height: area.height, lines: options.lines, leading, most: options.most }, (line) => set(line, weight).width);
  if (!lines.length || size <= 0) return area.y;
  lines.forEach((line, at) => {
    const { outline, width } = set(line, weight);
    const spare = area.width - width * size;
    const x = area.x + (middle ? spare / 2 : rtl ? spare : 0);
    items.push({ kind: "shape", colour, outline: place(outline, x, area.y + size * (capHeight + at * leading), size) });
  });
  return area.y + size * (capHeight + (lines.length - 1) * leading + 0.22);
}

function poster(piece: Piece, scene: Scene, design: QRDesign, words: Words, set: Setter): Page {
  const { width, height } = papers[piece.paper];
  const { ground, text } = coloursOf(piece.look, design);
  const items: Item[] = [{ kind: "shape", colour: ground, outline: box(0, 0, width, height) }];
  const margin = width * 0.065;
  const small = width * 0.045;
  const { rtl } = words;
  // A code nearly as wide as the sheet runs to its edges.
  const bleeds = piece.code > width - margin * 1.6;
  const code = bleeds ? width : Math.max(20, Math.min(piece.code, width - margin * 2, height * 0.72));
  const x = bleeds ? 0 : rtl ? width - margin - code : margin;
  const y = height - code - (bleeds ? 0 : margin);
  items.push({ kind: "code", scene: laid(scene, design, { ground, text }), x, y, size: code });

  const inner = width - margin * 2;
  const beside = inner - code - margin * 0.7;
  const notes: { text: string; lines: number }[] = [];
  if (words.line) notes.push({ text: words.line, lines: 2 });
  if (piece.address && words.address) notes.push({ text: words.address, lines: 1 });
  let bottom = y - margin * 0.7;
  if (!bleeds && beside > width * 0.24) {
    // Room next to the code: the small words stand there, on its lower edge.
    const column = { x: rtl ? margin : x + code + margin * 0.7, width: beside };
    const parts = notes.map((note) => {
      const { lines, size } = fitText(note.text, { width: beside, height: code / 2, lines: 5, leading: 1.3, most: small }, (line) => set(line, 500).width);
      return { ...note, height: lines.length * size * 1.3 };
    });
    let at = height - margin - parts.reduce((sum, part) => sum + part.height, 0) - (parts.length > 1 ? small * 0.5 : 0) + small * 0.3;
    for (const part of parts) {
      write(items, set, part.text, { ...column, y: at, height: part.height + 0.01 }, { weight: 500, colour: text, lines: 5, most: small, rtl });
      at += part.height + small * 0.5;
    }
  } else {
    for (const note of [...notes].reverse()) {
      const { lines, size } = fitText(note.text, { width: inner, height: small * 2.7, lines: note.lines, leading: 1.3, most: small }, (line) => set(line, 500).width);
      const high = size * (capHeight + (lines.length - 1) * 1.3);
      write(items, set, note.text, { x: margin, y: bottom - high, width: inner, height: small * 2.7 }, { weight: 500, colour: text, lines: note.lines, most: small, rtl });
      bottom -= high + small * 0.65;
    }
  }
  const top = margin;
  const room = bottom - top - (notes.length ? small * 0.4 : 0);
  if (words.headline && room > small) {
    const area = { x: margin, y: top, width: inner, height: room + small * 0.6 };
    write(items, set, words.headline, area, { weight: 900, colour: text, lines: 4, rtl });
  }
  return { width, height, items };
}

/** One face of a tent: words on one side, the code as high as the face on the other. */
function face(piece: Piece, scene: Scene, design: QRDesign, words: Words, set: Setter, width: number, height: number): Item[] {
  const colours = coloursOf(piece.look, design);
  const { text } = colours;
  const items: Item[] = [];
  const margin = height * 0.1;
  const x = words.rtl ? 0 : width - height;
  items.push({ kind: "code", scene: laid(scene, design, colours), x, y: 0, size: height });
  const left = words.rtl ? height + margin : margin;
  const inner = width - height - margin * 2;
  const small = height * 0.075;
  let bottom = height - margin;
  const notes = [piece.address ? words.address : "", words.line].filter(Boolean);
  for (const note of notes) {
    const { lines, size } = fitText(note, { width: inner, height: small * 4, lines: 3, leading: 1.3, most: small }, (line) => set(line, 500).width);
    const high = size * (capHeight + (lines.length - 1) * 1.3);
    write(items, set, note, { x: left, y: bottom - high, width: inner, height: small * 4 }, { weight: 500, colour: text, lines: 3, most: small, rtl: words.rtl });
    bottom -= high + small * 0.75;
  }
  if (words.headline) write(items, set, words.headline, { x: left, y: margin, width: inner, height: bottom - margin }, { weight: 900, colour: text, lines: 3, rtl: words.rtl });
  return items;
}

const turnOver = (outline: Outline, width: number, height: number): Outline => {
  // Half a turn keeps the direction of every outline, so holes stay holes.
  const out = [...outline];
  for (let at = 0; at < out.length; ) {
    const count = out[at] === 3 ? 0 : out[at] === 2 ? 4 : 2;
    for (let step = 1; step <= count; step += 2) {
      out[at + step] = width - out[at + step];
      out[at + step + 1] = height - out[at + step + 1];
    }
    at += count + 1;
  }
  return out;
};

export const flap = 15;

/** A tent stands on a base and shows two faces; the flap is glued under it. */
function tent(piece: Piece, scene: Scene, design: QRDesign, words: Words, set: Setter): Page {
  const paper = piece.paper === "A3" || piece.paper === "A5" || piece.paper === "Letter" ? piece.paper : "A4";
  const { width, height } = papers[paper];
  const { ground } = coloursOf(piece.look, design);
  const side = (height - flap) / 3;
  const shown = face(piece, scene, design, words, set, width, side);
  const move = (item: Item, turned: boolean, down: number): Item => {
    if (item.kind === "code") return turned ? { ...item, x: width - item.x - item.size, y: down + side - item.y - item.size, turned: true } : { ...item, y: item.y + down };
    if (item.kind !== "shape") return item;
    return { ...item, outline: place(turned ? turnOver(item.outline, width, side) : item.outline, 0, down) };
  };
  const folds = [flap, flap + side, flap + side * 2];
  return {
    width,
    height,
    items: [
      { kind: "shape", colour: ground, outline: box(0, flap, width, side * 2) },
      ...shown.map((item) => move(item, true, flap)),
      ...shown.map((item) => move(item, false, flap + side)),
      ...folds.map((y): Item => ({ kind: "line", x1: 0, y1: y, x2: width, y2: y, colour: y === folds[1] ? "#8a8373" : "#8a8373", width: 0.25, dash: [2, 2] })),
    ],
  };
}

export type Sticker = { scene: Scene; words: string };
type SheetPlan = { columns: number; rows: number; perPage: number; wide: number; high: number; left: number; top: number };

/**
 * How wide a code is on its sticker, quiet zone included. On a round one the corners of the code
 * itself have to stay inside the circle; its quiet zone may be cut.
 */
const codeOn = (piece: Piece, scene: Scene): number => (piece.shape === "round" ? (piece.sticker * 0.64 * scene.size) / Math.max(1, scene.size - scene.quiet * 2) : piece.sticker);

/** How many stickers a sheet takes, and where the first one goes. */
export function planSheet(piece: Piece): SheetPlan {
  const { width, height } = papers[piece.paper];
  const edge = 8;
  const round = piece.shape === "round";
  const band = piece.stickerWords && !round ? piece.sticker * 0.2 : 0;
  const wide = piece.sticker;
  const high = piece.sticker + band;
  const columns = Math.max(1, Math.floor((width - edge * 2 + piece.gap) / (wide + piece.gap)));
  const rows = Math.max(1, Math.floor((height - edge * 2 + piece.gap) / (high + piece.gap)));
  return {
    columns,
    rows,
    perPage: columns * rows,
    wide,
    high,
    left: (width - columns * wide - (columns - 1) * piece.gap) / 2,
    top: (height - rows * high - (rows - 1) * piece.gap) / 2,
  };
}

/** Fills as many sheets as the stickers need, one sticker with each step; one sticker alone fills a whole sheet. */
export function* stickerPages(piece: Piece, design: QRDesign, stickers: readonly Sticker[], set: Setter, rtl: boolean): Generator<void, Page[]> {
  if (!stickers.length) return [];
  const { width, height } = papers[piece.paper];
  const plan = planSheet(piece);
  const list = stickers.length === 1 ? Array.from({ length: plan.perPage }, () => stickers[0]) : stickers;
  const round = piece.shape === "round";
  const { background, transparentBackground } = design;
  // A round sticker has one plain colour up to its rim, also when the ground of the code is a gradient.
  const ground = transparentBackground ? carrying(design, ["#ffffff", ink]) : round && background.mode !== "solid" ? carrying(design, [background.color, background.color2, "#ffffff", ink]) : background.color;
  const pages: Page[] = [];
  const bare = new Map<Scene, Scene>();
  for (let start = 0; start < list.length; start += plan.perPage) {
    const items: Item[] = [];
    for (const [at, sticker] of list.slice(start, start + plan.perPage).entries()) {
      const column = rtl ? plan.columns - 1 - (at % plan.columns) : at % plan.columns;
      const x = plan.left + column * (plan.wide + piece.gap);
      const y = plan.top + Math.floor(at / plan.columns) * (plan.high + piece.gap);
      const rim = round ? circle(x + plan.wide / 2, y + plan.wide / 2, plan.wide / 2) : box(x, y, plan.wide, plan.high);
      items.push({ kind: "shape", colour: ground, outline: rim });
      let { scene } = sticker;
      if (round) {
        scene = bare.get(sticker.scene) ?? { ...sticker.scene, ground: null };
        bare.set(sticker.scene, scene);
      }
      const size = codeOn(piece, scene);
      items.push({ kind: "code", scene, x: x + (plan.wide - size) / 2, y: y + (plan.wide - size) / 2, size });
      if (piece.stickerWords && !round && sticker.words) {
        const colour = contrast(design.dotsFill.color, ground) >= 3 ? design.dotsFill.color : readable(ground);
        const band = plan.high - plan.wide;
        const area = { x: x + plan.wide * 0.08, y: y + plan.wide - plan.wide * 0.02, width: plan.wide * 0.84, height: band * 0.86 };
        write(items, set, sticker.words, area, { weight: 900, colour, lines: 2, most: band * 0.62, rtl, middle: true });
      }
      if (piece.cutLines) items.push({ kind: "outline", outline: rim, colour: "#a39a80", width: 0.2, dash: [1.5, 1.5] });
      yield;
    }
    pages.push({ width, height, items });
  }
  return pages;
}

/** The sheets of a piece. */
export function layOut(piece: Piece, scene: Scene, design: QRDesign, words: Words, set: Setter): Page[] {
  if (piece.kind === "poster") return [poster(piece, scene, design, words, set)];
  if (piece.kind === "tent") return [tent(piece, scene, design, words, set)];
  return finish(stickerPages(piece, design, [{ scene, words: words.headline }], set, words.rtl));
}

/** How wide the code comes out on paper, in millimetres. */
export function printedWidth(piece: Piece, scene: Scene): number {
  const { width, height } = papers[piece.paper];
  if (piece.kind === "tent") return (height - flap) / 3;
  if (piece.kind === "stickers") return codeOn(piece, scene);
  return piece.code > width - width * 0.065 * 1.6 ? width : Math.max(20, Math.min(piece.code, width * 0.87, height * 0.72));
}
