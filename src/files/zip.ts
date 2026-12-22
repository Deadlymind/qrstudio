/** Writes ZIP files. Pictures are compressed already, so everything is stored as it is. */
const table = new Uint32Array(256).map((_, at) => {
  let value = at;
  for (let step = 0; step < 8; step += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
export function crc32(bytes: Uint8Array): number {
  let value = 0xffffffff;
  for (const byte of bytes) value = table[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

type Entry = { name: string; bytes: Uint8Array<ArrayBuffer> };

export function zip(entries: readonly Entry[], when: Date): Blob {
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const date = ((Math.max(1980, when.getFullYear()) - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const files: Uint8Array<ArrayBuffer>[] = [];
  const index: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  for (const { name, bytes } of entries) {
    const path = new TextEncoder().encode(name);
    const sum = crc32(bytes);
    // What the entry and its line in the index have in common; bit 11 says that names are UTF-8.
    const common = (view: DataView, from: number) => {
      view.setUint16(from, 20, true);
      view.setUint16(from + 2, 0x0800, true);
      view.setUint16(from + 4, 0, true);
      view.setUint16(from + 6, time, true);
      view.setUint16(from + 8, date, true);
      view.setUint32(from + 10, sum, true);
      view.setUint32(from + 14, bytes.length, true);
      view.setUint32(from + 18, bytes.length, true);
      view.setUint16(from + 22, path.length, true);
    };
    const head = new Uint8Array(30 + path.length);
    const headView = new DataView(head.buffer);
    headView.setUint32(0, 0x04034b50, true);
    common(headView, 4);
    head.set(path, 30);
    const line = new Uint8Array(46 + path.length);
    const lineView = new DataView(line.buffer);
    lineView.setUint32(0, 0x02014b50, true);
    lineView.setUint16(4, 20, true);
    common(lineView, 6);
    lineView.setUint32(42, at, true);
    line.set(path, 46);
    files.push(head, bytes);
    index.push(line);
    at += head.length + bytes.length;
  }
  const size = index.reduce((sum, line) => sum + line.length, 0);
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, entries.length, true);
  view.setUint16(10, entries.length, true);
  view.setUint32(12, size, true);
  view.setUint32(16, at, true);
  return new Blob([...files, ...index, end], { type: "application/zip" });
}

/** Names that work on every system, and never the same one twice. */
export function namer(): (wanted: string, ending: string, fallback: string) => string {
  const used = new Set<string>();
  // Signs that turn the direction of writing could show a name backwards.
  const tidy = (text: string) => text.normalize("NFC").replace(/^[a-z]+:\/\/(?:www\.)?/i, "").replace(/:(?=\s)|[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "").replace(/[\p{Cc}<>:"/\\|?*]+/gu, "-").replace(/-{2,}/g, "-").replace(/^[\s.-]+/, "");
  return (wanted, ending, fallback) => {
    // Cut by whole characters: half an emoji is none.
    const short = Array.from(tidy(wanted)).slice(0, 60).join("").replace(/[\s.-]+$/, "") || fallback;
    // Windows keeps these names for its devices, with every ending.
    const clean = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i.test(short) ? `_${short}` : short;
    let name = `${clean}.${ending}`;
    for (let copy = 2; used.has(name.toLowerCase()); copy += 1) name = `${clean}-${copy}.${ending}`;
    used.add(name.toLowerCase());
    return name;
  };
}
