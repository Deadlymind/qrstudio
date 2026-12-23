/** Sets words as large as they fit into a box, and breaks the lines where that works best. */

/** Pieces that a line may be broken between, so not at a space that holds two words together. A language without spaces is cut into words by the browser. */
export function piecesOf(line: string): string[] {
  const spaced = line.trim().split(/[ \t\r\n]+/).filter(Boolean);
  if (!/[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/.test(line) || typeof Intl.Segmenter === "undefined") return spaced;
  return spaced.flatMap((part, index) => {
    const words = [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(part)].map(({ segment }) => segment);
    // Punctuation stays with the word before it, and small endings do not start a line.
    const joined: string[] = [];
    for (const word of words) {
      if (joined.length && (/^[\p{P}\p{M}ー]+$/u.test(word) || (word.length === 1 && /[\u3040-\u309f]/.test(word)))) joined[joined.length - 1] += word;
      else joined.push(word);
    }
    return index ? joined.map((word, at) => (at ? word : ` ${word}`)) : joined;
  });
}

const sticks = (piece: string) => /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/.test(piece);
/** Puts pieces back together the way they were written. */
export const joinPieces = (pieces: readonly string[]): string =>
  pieces.reduce((line, piece, at) => (at && !(sticks(piece) && sticks(pieces[at - 1]) && !piece.startsWith(" ")) ? `${line} ${piece.trim()}` : line + piece.trim()), "");

/** Breaks the pieces into at most `count` lines so that the longest is as short as possible. */
function balance(pieces: readonly string[], count: number, widthOf: (line: string) => number): { lines: string[]; width: number } {
  const total = pieces.length;
  const best: { width: number; cut: number }[][] = [];
  const width = (from: number, to: number) => widthOf(joinPieces(pieces.slice(from, to)));
  for (let lines = 0; lines <= count; lines += 1) best.push(Array.from({ length: total + 1 }, () => ({ width: Number.POSITIVE_INFINITY, cut: 0 })));
  best[0][0].width = 0;
  for (let lines = 1; lines <= count; lines += 1) {
    for (let to = 1; to <= total; to += 1) {
      for (let from = lines - 1; from < to; from += 1) {
        if (best[lines - 1][from].width === Number.POSITIVE_INFINITY) continue;
        const longest = Math.max(best[lines - 1][from].width, width(from, to));
        if (longest < best[lines][to].width) best[lines][to] = { width: longest, cut: from };
      }
    }
  }
  const out: string[] = [];
  let to = total;
  for (let lines = count; lines > 0; lines -= 1) {
    const { cut } = best[lines][to];
    out.unshift(joinPieces(pieces.slice(cut, to)));
    to = cut;
  }
  return { lines: out, width: best[count][total].width };
}

type Fitted = { lines: string[]; /** Font size in the units of the box. */ size: number };

/**
 * `widthOf` gives the width of a line at a font size of 1. Line breaks the writer made
 * are kept. `most` limits the size, `leading` is the distance of the lines at size 1.
 */
export function fitText(text: string, box: { width: number; height: number; lines: number; leading: number; most?: number }, widthOf: (line: string) => number): Fitted {
  const given = text.split(/\n/).map((line) => line.trim()).filter(Boolean);
  if (!given.length) return { lines: [], size: 0 };
  const sizeFor = (width: number, count: number) => Math.min(box.width / Math.max(width, 1e-6), box.height / (count * box.leading), box.most ?? Number.POSITIVE_INFINITY);
  if (given.length > 1) return { lines: given, size: sizeFor(Math.max(...given.map(widthOf)), given.length) };
  const pieces = piecesOf(given[0]);
  let best: Fitted = { lines: [given[0]], size: 0 };
  for (let count = 1; count <= Math.min(box.lines, pieces.length); count += 1) {
    const { lines, width } = balance(pieces, count, widthOf);
    const size = sizeFor(width, count);
    // One more line has to earn its place.
    if (size > best.size * 1.04) best = { lines, size };
  }
  return best;
}
