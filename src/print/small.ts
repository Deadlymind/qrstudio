import type { QRDesign } from "@/qr/design";
import type { Scene } from "@/qr/scene";
import { pageMarkup, type Page } from "./page";
import { flap, layOut, type Piece, type PieceKind, type Setter, type Words } from "./pieces";

/** What the three pieces will look like, small enough to choose from: the visitor's own code and words on each. */

/** Each of them is drawn into a field of this size. Narrow tiles show only the middle of it, about 100 wide. */
export const field = { width: 132, height: 132 } as const;
const edge = 7;

const sheet = (page: Page, id: string) => `<path fill="#fff" d="M0 0h${page.width}v${page.height}H0z"/>${pageMarkup(page, id)}`;

/** A sheet on the wall. */
function hanging(page: Page, id: string): string {
  const scale = Math.min((field.width - edge * 2) / page.width, (field.height - edge * 2) / page.height);
  return `<g transform="translate(${(field.width - page.width * scale) / 2} ${(field.height - page.height * scale) / 2}) scale(${scale})">${sheet(page, id)}</g>`;
}

/** The tent, folded and standing on a table: its front face, and the open side with the edge of the back. */
function standing(page: Page, id: string): string {
  const side = (page.height - flap) / 3;
  const front = `matrix(${62 / page.width} ${9 / page.width} ${-9 / side} ${38 / side} 17 32)`;
  return [
    `<path fill="#4b4328" d="M0 74h${field.width}v${field.height - 74}H0z"/>`,
    // The widest of the three: in a narrow tile the style sheet makes it smaller.
    `<g class="standing"><g transform="translate(${field.width / 2} ${field.height / 2}) scale(1.42) translate(-49.5 -55.5)">`,
    '<path fill="#16130b" d="M79 41 70 79 91 71z"/><path fill="none" stroke="#fff" stroke-width="1.4" d="M79 41 91 71"/>',
    `<clipPath id="${id}-face"><path d="M0 ${flap + side}h${page.width}v${side}H0z"/></clipPath>`,
    `<g transform="${front} translate(0 ${-flap - side})"><g clip-path="url(#${id}-face)">${sheet(page, id)}</g></g></g></g>`,
  ].join("");
}

export function smallPieces(piece: Piece, scene: Scene, design: QRDesign, words: Words, set: Setter): Record<PieceKind, string> {
  const first = (kind: PieceKind) => layOut({ ...piece, kind }, scene, design, words, set)[0];
  return { poster: hanging(first("poster"), "small-poster"), tent: standing(first("tent"), "small-tent"), stickers: hanging(first("stickers"), "small-stickers") };
}
