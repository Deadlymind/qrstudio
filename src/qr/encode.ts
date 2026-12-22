/**
 * A QR code encoder after ISO/IEC 18004, written for this app.
 *
 * It splits the content into numeric, alphanumeric and byte runs so that the
 * code gets as coarse as possible (coarse codes read from further away), and it
 * remembers which byte and which repair block every module belongs to. That map
 * is what tells exactly how much of a code a logo may cover.
 */

export type Level = "L" | "M" | "Q" | "H";
export const levels: readonly Level[] = ["L", "M", "Q", "H"];

export type Mode = "numeric" | "alphanumeric" | "byte";
export type Run = { mode: Mode; bytes: Uint8Array };

/** What a module is for. */
export const role = { data: 0, finder: 1, separator: 2, timing: 3, alignment: 4, format: 5 } as const;

export type Code = {
  /** Modules along one side, without the quiet zone. */
  size: number;
  version: number;
  level: Level;
  mask: number;
  /** 1 where a module is dark, row by row. */
  dark: Uint8Array;
  /** One of `role` for every module. */
  role: Uint8Array;
  /** The number of the codeword a data module belongs to, or -1. */
  word: Int16Array;
  /** The repair block of every codeword. */
  block: Int16Array;
  /** How many wrong codewords each block can repair. */
  repairs: number;
  blocks: number;
};

const perBlock: Record<Level, readonly number[]> = {
  L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
};
const blockCount: Record<Level, readonly number[]> = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};

/* ------------------------------ capacity ------------------------------ */

/** Modules left for data and repair bytes once all fixed patterns are drawn. */
function rawBits(version: number): number {
  let bits = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const marks = Math.floor(version / 7) + 2;
    bits -= (25 * marks - 10) * marks - 55;
    if (version >= 7) bits -= 36;
  }
  return bits;
}
const words = (version: number) => Math.floor(rawBits(version) / 8);
/** Bytes a version holds at a level, before the mode headers. */
export const roomFor = (version: number, level: Level): number => words(version) - perBlock[level][version] * blockCount[level][version];

/* ------------------------------ content ------------------------------- */

const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
const isDigit = (byte: number) => byte >= 48 && byte <= 57;
const alphaAt = (byte: number) => (byte < 128 ? alphabet.indexOf(String.fromCharCode(byte)) : -1);

const modeBits: Record<Mode, number> = { numeric: 1, alphanumeric: 2, byte: 4 };
const countBits: Record<Mode, readonly [number, number, number]> = { numeric: [10, 12, 14], alphanumeric: [9, 11, 13], byte: [8, 16, 16] };
const range = (version: number) => (version < 10 ? 0 : version < 27 ? 1 : 2);

function runBits(run: Run, version: number): number {
  const count = run.bytes.length;
  const size = countBits[run.mode][range(version)];
  if (count >= 1 << size) return Number.POSITIVE_INFINITY;
  const body = run.mode === "byte" ? count * 8 : run.mode === "numeric" ? Math.floor(count / 3) * 10 + [0, 4, 7][count % 3] : Math.floor(count / 2) * 11 + (count % 2) * 6;
  return 4 + size + body;
}

const modes: readonly Mode[] = ["byte", "alphanumeric", "numeric"];
// A sixth of a bit is the smallest unit in which all three modes cost whole numbers.
const cost = [48, 33, 20];

/** The cheapest way to split the bytes into runs, for the header sizes of one range of versions. */
function split(bytes: Uint8Array, version: number): Run[] {
  if (!bytes.length) return [];
  const heads = modes.map((mode) => (4 + countBits[mode][range(version)]) * 6);
  let prices = [...heads];
  const from: Uint8Array[] = [];
  for (const byte of bytes) {
    const fits = [true, alphaAt(byte) >= 0, isDigit(byte)];
    const step = new Uint8Array(3).fill(255);
    const next = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    for (let mode = 0; mode < 3; mode += 1) {
      if (!fits[mode]) continue;
      next[mode] = prices[mode] + cost[mode];
      step[mode] = mode;
    }
    // Changing the mode after this byte costs a header, and the run before it ends on a whole bit.
    for (let to = 0; to < 3; to += 1) {
      for (let mode = 0; mode < 3; mode += 1) {
        const price = Math.ceil(next[mode] / 6) * 6 + heads[to];
        if (fits[mode] && price < next[to]) {
          next[to] = price;
          step[to] = mode;
        }
      }
    }
    from.push(step);
    prices = next;
  }
  let mode = prices.indexOf(Math.min(...prices));
  const chosen = new Uint8Array(bytes.length);
  for (let at = bytes.length - 1; at >= 0; at -= 1) {
    mode = from[at][mode];
    chosen[at] = mode;
  }
  const runs: Run[] = [];
  let start = 0;
  for (let at = 1; at <= bytes.length; at += 1) {
    if (at < bytes.length && chosen[at] === chosen[start]) continue;
    runs.push({ mode: modes[chosen[start]], bytes: bytes.subarray(start, at) });
    start = at;
  }
  return runs;
}

const toBytes = (content: string | Uint8Array) => (typeof content === "string" ? new TextEncoder().encode(content) : content);

/**
 * jsQR, the decoder behind most scanners that run in a web page, looks for the
 * markers of version 23 in the wrong place (74 instead of 78) and can lose the whole
 * code over it. One size up costs 4 modules in 109 and reads everywhere.
 */
const avoided = 23;

function fit(bytes: Uint8Array, level: Level, wanted?: number): { version: number; runs: Run[] } | null {
  let runs: Run[] = [];
  let known = -1;
  for (let version = wanted ?? 1; version <= 40; version += 1) {
    if (version === avoided && !wanted) continue;
    if (range(version) !== known) {
      runs = split(bytes, version);
      known = range(version);
    }
    let bits = 0;
    for (const run of runs) bits += runBits(run, version);
    if (bits <= roomFor(version, level) * 8) return { version, runs };
  }
  return null;
}

/* ---------------------------- repair bytes ---------------------------- */

const powers = new Uint8Array(512);
const logs = new Uint8Array(256);
for (let at = 0, value = 1; at < 255; at += 1) {
  powers[at] = value;
  powers[at + 255] = value;
  logs[value] = at;
  value = value & 128 ? (value << 1) ^ 0x11d : value << 1;
}
const multiply = (a: number, b: number) => (a && b ? powers[logs[a] + logs[b]] : 0);

const generators = new Map<number, Uint8Array>();
function generator(degree: number): Uint8Array {
  const known = generators.get(degree);
  if (known) return known;
  const made = new Uint8Array(degree);
  made[degree - 1] = 1;
  for (let step = 0, root = 1; step < degree; step += 1) {
    for (let at = 0; at < degree; at += 1) made[at] = multiply(made[at], root) ^ (at + 1 < degree ? made[at + 1] : 0);
    root = multiply(root, 2);
  }
  generators.set(degree, made);
  return made;
}

function repairBytes(data: Uint8Array, degree: number): Uint8Array {
  const divisor = generator(degree);
  const rest = new Uint8Array(degree);
  for (const byte of data) {
    const factor = byte ^ rest[0];
    rest.copyWithin(0, 1);
    rest[degree - 1] = 0;
    for (let at = 0; at < degree; at += 1) rest[at] ^= multiply(divisor[at], factor);
  }
  return rest;
}

/* ----------------------------- the matrix ----------------------------- */

function markPositions(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const last = version * 4 + 10;
  return [6, ...Array.from({ length: count - 1 }, (_, index) => last - (count - 2 - index) * step)];
}

const masks: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** How hard a finished matrix would be to read: the four rules of the standard. */
function penalty(dark: Uint8Array, size: number): number {
  let score = 0;
  let total = 0;
  for (const across of [true, false]) {
    for (let line = 0; line < size; line += 1) {
      let length = 0;
      let colour = -1;
      let history = 0;
      for (let at = 0; at < size; at += 1) {
        const bit = across ? dark[line * size + at] : dark[at * size + line];
        if (across) total += bit;
        if (bit === colour) {
          length += 1;
          if (length === 5) score += 3;
          else if (length > 5) score += 1;
        } else {
          colour = bit;
          length = 1;
        }
        // Eleven modules in a row that look like a finder with four light ones beside it.
        history = ((history << 1) | bit) & 0x7ff;
        if (at >= 10 && (history === 0x05d || history === 0x5d0)) score += 40;
      }
    }
  }
  for (let y = 0; y < size - 1; y += 1) {
    for (let x = 0; x < size - 1; x += 1) {
      const sum = dark[y * size + x] + dark[y * size + x + 1] + dark[(y + 1) * size + x] + dark[(y + 1) * size + x + 1];
      if (sum === 0 || sum === 4) score += 3;
    }
  }
  return score + Math.floor(Math.abs((total * 20) / (size * size) - 10)) * 10;
}

const levelBits: Record<Level, number> = { L: 1, M: 0, Q: 3, H: 2 };

function drawFormat(dark: Uint8Array, size: number, level: Level, mask: number): void {
  const data = (levelBits[level] << 3) | mask;
  let rest = data;
  for (let step = 0; step < 10; step += 1) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
  const bits = ((data << 10) | rest) ^ 0x5412;
  const set = (x: number, y: number, at: number) => {
    dark[y * size + x] = (bits >>> at) & 1;
  };
  for (let at = 0; at < 6; at += 1) set(8, at, at);
  set(8, 7, 6);
  set(8, 8, 7);
  set(7, 8, 8);
  for (let at = 9; at < 15; at += 1) set(14 - at, 8, at);
  for (let at = 0; at < 8; at += 1) set(size - 1 - at, 8, at);
  for (let at = 8; at < 15; at += 1) set(8, size - 15 + at, at);
  dark[(size - 8) * size + 8] = 1;
}

function drawFixed(version: number): { size: number; dark: Uint8Array; roles: Uint8Array } {
  const size = version * 4 + 17;
  const dark = new Uint8Array(size * size);
  const roles = new Uint8Array(size * size);
  const set = (x: number, y: number, bit: boolean | number, kind: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    dark[y * size + x] = bit ? 1 : 0;
    roles[y * size + x] = kind;
  };
  for (let at = 0; at < size; at += 1) {
    set(6, at, at % 2 === 0, role.timing);
    set(at, 6, at % 2 === 0, role.timing);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, ring !== 2 && ring !== 4, ring === 4 ? role.separator : role.finder);
      }
    }
  }
  const marks = markPositions(version);
  const last = marks.length - 1;
  marks.forEach((cy, row) => {
    marks.forEach((cx, column) => {
      if ((row === 0 && column === 0) || (row === 0 && column === last) || (row === last && column === 0)) return;
      for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1, role.alignment);
    });
  });
  // Room for the format bits; they are written once the mask is known.
  for (let at = 0; at < 9; at += 1) {
    if (at !== 6) {
      set(8, at, 0, role.format);
      set(at, 8, 0, role.format);
    }
  }
  for (let at = 0; at < 8; at += 1) {
    set(size - 1 - at, 8, 0, role.format);
    set(8, size - 1 - at, 0, role.format);
  }
  if (version >= 7) {
    let rest = version;
    for (let step = 0; step < 12; step += 1) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const bits = (version << 12) | rest;
    for (let at = 0; at < 18; at += 1) {
      const a = size - 11 + (at % 3);
      const b = Math.floor(at / 3);
      set(a, b, (bits >>> at) & 1, role.format);
      set(b, a, (bits >>> at) & 1, role.format);
    }
  }
  return { size, dark, roles };
}

/** Turns the runs into the final row of codewords, data and repair bytes interleaved. */
function codewords(runs: readonly Run[], version: number, level: Level): { stream: Uint8Array; block: Int16Array } {
  const room = roomFor(version, level);
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let at = length - 1; at >= 0; at -= 1) bits.push((value >>> at) & 1);
  };
  for (const { mode, bytes } of runs) {
    push(modeBits[mode], 4);
    push(bytes.length, countBits[mode][range(version)]);
    if (mode === "byte") for (const byte of bytes) push(byte, 8);
    else if (mode === "numeric") {
      for (let at = 0; at < bytes.length; at += 3) {
        const digits = bytes.subarray(at, at + 3);
        push(Number(String.fromCharCode(...digits)), digits.length * 3 + 1);
      }
    } else {
      for (let at = 0; at + 1 < bytes.length; at += 2) push(alphaAt(bytes[at]) * 45 + alphaAt(bytes[at + 1]), 11);
      if (bytes.length % 2) push(alphaAt(bytes[bytes.length - 1]), 6);
    }
  }
  push(0, Math.min(4, room * 8 - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  const data = new Uint8Array(room);
  bits.forEach((bit, at) => {
    data[at >>> 3] |= bit << (7 - (at & 7));
  });
  for (let at = bits.length / 8, pad = 0xec; at < room; at += 1, pad ^= 0xec ^ 0x11) data[at] = pad;

  const count = blockCount[level][version];
  const repair = perBlock[level][version];
  const total = words(version);
  const short = count - (total % count);
  const shortLength = Math.floor(total / count) - repair;
  const parts: { data: Uint8Array; repair: Uint8Array }[] = [];
  for (let index = 0, at = 0; index < count; index += 1) {
    const length = shortLength + (index < short ? 0 : 1);
    const part = data.subarray(at, at + length);
    parts.push({ data: part, repair: repairBytes(part, repair) });
    at += length;
  }
  const stream = new Uint8Array(total);
  const block = new Int16Array(total);
  let at = 0;
  const add = (byte: number, index: number) => {
    stream[at] = byte;
    block[at] = index;
    at += 1;
  };
  for (let row = 0; row <= shortLength; row += 1) parts.forEach((part, index) => (row < part.data.length ? add(part.data[row], index) : undefined));
  for (let row = 0; row < repair; row += 1) parts.forEach((part, index) => add(part.repair[row], index));
  return { stream, block };
}

/** The coarsest code that holds the content at this level, or null when there is too much of it. */
export function encode(content: string | Uint8Array, level: Level, options: { mask?: number; version?: number } = {}): Code | null {
  const found = fit(toBytes(content), level, options.version);
  if (!found) return null;
  const { version, runs } = found;
  const { stream, block } = codewords(runs, version, level);
  const { size, dark, roles } = drawFixed(version);
  const word = new Int16Array(size * size).fill(-1);

  let bit = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upwards = ((right + 1) & 2) === 0;
    for (let step = 0; step < size; step += 1) {
      const y = upwards ? size - 1 - step : step;
      for (const x of [right, right - 1]) {
        const at = y * size + x;
        if (roles[at] !== role.data || bit >= stream.length * 8) continue;
        dark[at] = (stream[bit >>> 3] >>> (7 - (bit & 7))) & 1;
        word[at] = bit >>> 3;
        bit += 1;
      }
    }
  }

  let best = dark;
  let bestMask = -1;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask += 1) {
    if (options.mask !== undefined && options.mask !== mask) continue;
    const trial = dark.slice();
    const flips = masks[mask];
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (roles[y * size + x] === role.data && flips(x, y)) trial[y * size + x] ^= 1;
    drawFormat(trial, size, level, mask);
    const score = options.mask === undefined ? penalty(trial, size) : 0;
    if (score < bestScore) {
      best = trial;
      bestMask = mask;
      bestScore = score;
    }
  }
  return { size, version, level, mask: bestMask, dark: best, role: roles, word, block, repairs: Math.floor(perBlock[level][version] / 2), blocks: blockCount[level][version] };
}

/** The version the content needs, or null when it does not fit in any. */
export const versionFor = (content: string | Uint8Array, level: Level): number | null => fit(toBytes(content), level)?.version ?? null;

/** The strongest level that costs nothing: the code stays exactly as coarse. */
export function freeLevel(content: string | Uint8Array, level: Level): Level {
  const version = versionFor(content, level);
  let best = level;
  if (version === null) return best;
  for (const next of levels.slice(levels.indexOf(level) + 1)) if (versionFor(content, next) === version) best = next;
  return best;
}

/**
 * What it costs to hide some modules: for the block that suffers most, how many of
 * its codewords are touched, next to how many it can repair.
 */
export function damage(code: Code, hidden: (x: number, y: number) => boolean): { worst: number; repairs: number } {
  const touched = new Set<number>();
  for (let y = 0; y < code.size; y += 1) {
    for (let x = 0; x < code.size; x += 1) {
      const word = code.word[y * code.size + x];
      if (word >= 0 && hidden(x, y)) touched.add(word);
    }
  }
  const perOne = new Array<number>(code.blocks).fill(0);
  for (const word of touched) perOne[code.block[word]] += 1;
  return { worst: Math.max(0, ...perOne), repairs: code.repairs };
}
