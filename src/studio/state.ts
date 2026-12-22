import { CONTENT_TYPES, defaultContents, encodeContent, isContentType, normalizeUrl, readContent, type ContentType, type ContentValues, type EncodeResult } from "@/qr/content";
import { DEFAULT_DESIGN, readDesign, type QRDesign } from "@/qr/design";
import { encode, levels, versionFor, type Code } from "@/qr/encode";
import { sampleOf } from "@/qr/samples";
import { buildScene, fairLogoSize, type Scene } from "@/qr/scene";
import { defaultPiece, papers, type Look, type Paper, type Piece, type PieceKind } from "@/print/pieces";

/** Everything a visitor makes. Undo, the draft and saved designs all work on this one value. */
export type Doc = {
  type: ContentType;
  contents: Record<ContentType, ContentValues>;
  design: QRDesign;
  /** Printed width of the code in millimetres, quiet zone included. */
  width: number;
  piece: Piece;
  /** The saved design this is a version of. */
  saved: { id: string; name: string } | null;
};

export const widths = { min: 10, max: 2000, usual: 120 } as const;

export const newDoc = (): Doc => ({ type: "url", contents: defaultContents(), design: DEFAULT_DESIGN, width: widths.usual, piece: defaultPiece, saved: null });

const alike = (a: unknown, b: unknown) => a === b || (!!a && !!b && typeof a === "object" && JSON.stringify(a) === JSON.stringify(b));
/** Whether there is nothing in it yet that anybody would miss. */
export function isUntouched(doc: Doc): boolean {
  if (doc.type !== "url" || doc.width !== widths.usual || !alike(doc.piece, defaultPiece)) return false;
  const start = defaultContents();
  return (
    (Object.keys(DEFAULT_DESIGN) as (keyof QRDesign)[]).every((key) => alike(doc.design[key], DEFAULT_DESIGN[key])) &&
    CONTENT_TYPES.every(({ id }) => Object.entries(start[id]).every(([key, value]) => doc.contents[id][key] === value))
  );
}

/* ------------------------------ what is shown ----------------------------- */

export type Shown = {
  result: EncodeResult;
  /** What the code on the page holds. While fields are empty, that is an example. */
  content: string;
  /** "own" leads to this page; it may be saved. An "example" may not, so that nobody prints it by mistake. */
  state: "ready" | "own" | "example" | "invalid" | "too-long";
  code: Code | null;
  scene: Scene | null;
};

const holds = (doc: Pick<Doc, "type" | "contents">, address: string) => {
  const result = encodeContent(doc.type, doc.contents[doc.type]);
  const own = result.empty && doc.type === "url";
  return { result, own, content: result.payload ?? (own ? address : result.empty ? (encodeContent(doc.type, sampleOf(doc.type).values).payload ?? address) : "") };
};

/** `address` is where this app lives; its code is the first one a visitor sees. */
export function show(doc: Pick<Doc, "type" | "contents" | "design">, address: string): Shown {
  const { result, own, content } = holds(doc, address);
  const code = content ? encode(content, doc.design.errorCorrection) : null;
  const state = !content ? "invalid" : !code ? "too-long" : own ? "own" : result.empty ? "example" : "ready";
  return { result, content, state, code, scene: code ? buildScene(code, doc.design) : null };
}

/**
 * What a design becomes with a logo on it. A logo hides squares, so the code gets as
 * much repair as its content has room for, and the logo no more of it than is wise.
 */
export function withLogo(doc: Doc, logo: string, logoShape: number, address: string): Pick<QRDesign, "logo" | "logoShape" | "logoSize" | "errorCorrection"> {
  const { design } = doc;
  const { content } = holds(doc, address);
  const stronger = [...levels].reverse().slice(0, levels.length - 1 - levels.indexOf(design.errorCorrection));
  const errorCorrection = (content ? stronger.find((level) => level !== "M" && versionFor(content, level) !== null) : stronger[0]) ?? design.errorCorrection;
  const next = { ...design, logo, logoShape, errorCorrection, logoSize: design.logo ? design.logoSize : DEFAULT_DESIGN.logoSize };
  const code = content ? encode(content, errorCorrection) : null;
  return { logo, logoShape, errorCorrection, logoSize: code ? fairLogoSize(code, next) : next.logoSize };
}

/** The big field takes anything: what is a web address becomes a link, everything else a text. */
export function typeAnything(doc: Doc, value: string): Doc {
  const [type, other]: ContentType[] = !value.trim() || normalizeUrl(value) ? ["url", "text"] : ["text", "url"];
  // Both kinds have one field, named like the kind. What was typed so far moves over and leaves nothing behind.
  return { ...doc, type, contents: { ...doc.contents, [type]: { [type]: value }, ...(doc.type === other ? { [other]: { [other]: "" } } : {}) } };
}
export const typedIn = (doc: Doc): string => (doc.type === "text" ? doc.contents.text.text : doc.contents.url.url);

/* ----------------------------- stored documents ---------------------------- */

const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" ? (value as Record<string, unknown>) : {});
const between = (value: unknown, min: number, max: number, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback);
const words = (value: unknown) => (typeof value === "string" ? value.slice(0, 300) : null);

function readPiece(value: unknown): Piece {
  const from = record(value);
  const one = <T extends string>(key: string, list: readonly T[], fallback: T) => (list.includes(from[key] as T) ? (from[key] as T) : fallback);
  const flag = (key: keyof Piece, fallback: boolean) => (typeof from[key] === "boolean" ? (from[key] as boolean) : fallback);
  return {
    kind: one<PieceKind>("kind", ["poster", "tent", "stickers"], defaultPiece.kind),
    paper: one<Paper>("paper", Object.keys(papers) as Paper[], defaultPiece.paper),
    look: one<Look>("look", ["yellow", "white", "ink", "own"], defaultPiece.look),
    headline: words(from.headline),
    line: words(from.line),
    address: flag("address", defaultPiece.address),
    code: between(from.code, 20, 297, defaultPiece.code),
    sticker: between(from.sticker, 20, 150, defaultPiece.sticker),
    shape: one("shape", ["square", "round"], defaultPiece.shape),
    gap: between(from.gap, 0, 20, defaultPiece.gap),
    cutLines: flag("cutLines", defaultPiece.cutLines),
    stickerWords: flag("stickerWords", defaultPiece.stickerWords),
  };
}

/** Makes a safe document out of whatever this browser had kept. */
export function readDoc(value: unknown): Doc {
  const from = record(value);
  const contents = record(from.contents);
  const saved = record(from.saved);
  return {
    type: isContentType(from.type) ? from.type : "url",
    contents: Object.fromEntries(CONTENT_TYPES.map(({ id }) => [id, readContent(id, contents[id])])) as Doc["contents"],
    design: readDesign(from.design),
    width: between(from.width, widths.min, widths.max, widths.usual),
    piece: readPiece(from.piece),
    saved: typeof saved.id === "string" && typeof saved.name === "string" ? { id: saved.id, name: saved.name } : null,
  };
}
