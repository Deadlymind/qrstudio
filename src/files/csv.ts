/** Reads tables as spreadsheets write them: comma, semicolon or tab, quotes, line breaks inside quotes. */
export type Table = { head: string[]; rows: string[][]; /** Whether `head` comes from the first row; else the columns are called A, B, C. */ named: boolean };

/** How the older half of the world's spreadsheets writes the letters of a language. */
const pages: Readonly<Record<string, string>> = { ar: "windows-1256", ja: "shift_jis", ko: "euc-kr", pl: "windows-1250", ru: "windows-1251", tr: "windows-1254", uk: "windows-1251", ur: "windows-1256", vi: "windows-1258", zh: "gb18030" };

/** The text of a table's file. Spreadsheets write UTF-8, UTF-16 or, on older systems, what their country used before. */
export function textOf(file: ArrayBuffer, language = "en"): string {
  const bytes = new Uint8Array(file);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Three accents in a row are no western word. Most likely it is a Cyrillic one.
    const accents = bytes.some((byte, at) => byte >= 0xc0 && bytes[at + 1] >= 0xc0 && bytes[at + 2] >= 0xc0);
    return new TextDecoder(pages[language] ?? (accents ? "windows-1251" : "windows-1252")).decode(bytes);
  }
}

const signs = [",", ";", "\t", "|"] as const;

/** The sign that splits the first lines most evenly, not counting what is inside quotes. */
export function separatorOf(text: string): string {
  const counts = signs.map((sign) => {
    const perLine: number[] = [];
    let quoted = false;
    let count = 0;
    for (const letter of text.slice(0, 20000)) {
      if (letter === '"') quoted = !quoted;
      else if (!quoted && letter === sign) count += 1;
      else if (!quoted && letter === "\n") {
        perLine.push(count);
        count = 0;
        if (perLine.length === 20) break;
      }
    }
    if (perLine.length < 20 && count) perLine.push(count);
    const first = perLine[0] ?? 0;
    return first ? first * (perLine.filter((each) => each === first).length / perLine.length) : 0;
  });
  const best = Math.max(...counts);
  return best > 0 ? signs[counts.indexOf(best)] : ",";
}

/** Spaces around a cell are left out, unless quotes hold them or tabs do: those come from a spreadsheet and not from fingers. */
export function parseTable(source: string): string[][] {
  // Excel lets a file name its separator in a first line of its own.
  const [, named, text] = /^\uFEFF?(?:sep=(.)\n)?([\s\S]*)$/i.exec(source.replace(/\r\n?/g, "\n")) ?? [];
  const separator = named ?? separatorOf(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let state: "bare" | "quoted" | "closed" = "bare";
  const endCell = () => {
    row.push(state === "bare" && separator !== "\t" ? cell.trim() : cell);
    cell = "";
    state = "bare";
  };
  const endRow = () => {
    endCell();
    if (row.some((each) => each.trim())) rows.push(row);
    row = [];
  };
  for (let at = 0; at < text.length; at += 1) {
    const letter = text[at];
    if (state === "quoted") {
      if (letter !== '"') cell += letter;
      else if (text[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else state = "closed";
    } else if (letter === '"' && state === "bare" && !cell.trim()) {
      cell = "";
      state = "quoted";
    } else if (letter === separator) endCell();
    else if (letter === "\n") endRow();
    else if (state === "bare" || letter.trim()) cell += letter;
  }
  endRow();
  return rows;
}

/** An address, a number, a date or a mail address: nobody writes such a thing above a column. */
const looksLikeData = (cell: string) => /^(?:https?:\/\/|www\.|\+?\p{Nd}[\p{Nd}\s().:/-]{4,}$|[^\s@]+@[^\s@]+\.)/iu.test(cell.trim()) || /^[\p{L}\p{Nd}_-]+(?:\.[\p{L}\p{Nd}_-]+)+(?:\/\S*)?$/u.test(cell.trim());

/** Whether the first row names the columns. */
function headed([first, ...others]: readonly string[][], knows: (cell: string) => boolean): boolean {
  if (first.some(looksLikeData)) return false;
  if (first.some(knows)) return true;
  // Data below and none above it: a heading, in whatever language.
  const some = others.slice(0, 20);
  if (first.some((_cell, at) => some.filter((row) => looksLikeData(row[at])).length * 2 > some.length)) return true;
  // A plain list has none; a table with several columns mostly does.
  return first.length > 1;
}

type Reading = { /** Said by hand; without it the table is judged by what stands in it. */ heading?: boolean; /** Whether something is a usual name for a column. */ knows?: (cell: string) => boolean };

export function readTable(source: string, { heading, knows = () => false }: Reading = {}): Table {
  const rows = parseTable(source);
  if (!rows.length) return { head: [], rows: [], named: false };
  const width = rows.reduce((most, row) => Math.max(most, row.length), 0);
  const even = rows.map((row) => Array.from({ length: width }, (_, at) => row[at] ?? ""));
  // A single row is never only a heading.
  const named = even.length > 1 && (heading ?? headed(even, knows));
  const head = Array.from({ length: width }, (_, at) => (named && even[0][at].trim()) || letterOf(at));
  return { head, rows: named ? even.slice(1) : even, named };
}

/** By this a table is known again after somebody has changed the rows below. */
export const firstLine = (source: string): string => source.trimStart().split(/[\r\n]/, 1)[0].trim();

/** A, B … Z, AA, as spreadsheets name their columns. */
export function letterOf(at: number): string {
  let name = "";
  for (let rest = at + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) name = String.fromCharCode(65 + ((rest - 1) % 26)) + name;
  return name;
}
