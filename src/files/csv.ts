/** Reads tables as spreadsheets write them: comma, semicolon or tab, quotes, line breaks inside quotes. */
export type Table = { head: string[]; rows: string[][] };

/** The text of a table's file. Spreadsheets write UTF-8, UTF-16 or, on older systems, one byte for each letter. */
export function textOf(file: ArrayBuffer): string {
  const bytes = new Uint8Array(file);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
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

export function parseTable(source: string): string[][] {
  const text = source.replace(/^\uFEFF/, "");
  const separator = separatorOf(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    if (row.some((each) => each.trim())) rows.push(row);
    row = [];
  };
  for (let at = 0; at < text.length; at += 1) {
    const letter = text[at];
    if (quoted) {
      if (letter !== '"') cell += letter;
      else if (text[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else quoted = false;
    } else if (letter === '"' && !cell.trim()) {
      cell = "";
      quoted = true;
    } else if (letter === separator) endCell();
    else if (letter === "\n") endRow();
    else if (letter !== "\r" || text[at + 1] !== "\n") cell += letter === "\r" ? " " : letter;
  }
  endRow();
  return rows;
}

const looksLikeData = (cell: string) => /^(?:https?:\/\/|www\.|\+?\d[\d\s().-]{4,}$|[^\s@]+@[^\s@]+\.)/i.test(cell.trim()) || /^[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/.test(cell.trim());

/** Takes the first row as headings unless it looks like data itself. */
export function readTable(source: string): Table {
  const rows = parseTable(source);
  if (!rows.length) return { head: [], rows: [] };
  const width = rows.reduce((most, row) => Math.max(most, row.length), 0);
  const even = rows.map((row) => Array.from({ length: width }, (_, at) => (row[at] ?? "").trim()));
  const named = even.length > 1 && !even[0].some(looksLikeData) && even[0].some(Boolean);
  const head = named ? even[0].map((name, at) => name || letterOf(at)) : Array.from({ length: width }, (_, at) => letterOf(at));
  return { head, rows: named ? even.slice(1) : even };
}

/** A, B … Z, AA, as spreadsheets name their columns. */
export function letterOf(at: number): string {
  let name = "";
  for (let rest = at + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) name = String.fromCharCode(65 + ((rest - 1) % 26)) + name;
  return name;
}
