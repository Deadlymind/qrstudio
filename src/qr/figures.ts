/** Figures the way people write and copy them: in the digits of their script, with a comma, in degrees and minutes. */

const isDigit = (code: number): boolean => /\p{Nd}/u.test(String.fromCodePoint(code));
/** The digits of a script follow each other from its zero on, so the way back to the zero is the value. */
const valueOf = (digit: string): string => {
  const code = digit.codePointAt(0) ?? 48;
  let value = 0;
  while (value < 9 && isDigit(code - value - 1)) value += 1;
  return String(value);
};

/**
 * The same text with plain digits, signs and spaces. A telephone copies its numbers with
 * invisible marks around them, an encyclopedia writes a longer minus.
 */
export const plainFigures = (text: string): string =>
  text
    .normalize("NFKC")
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\u066b/g, ".")
    .replace(/[^\p{ASCII}]/gu, (sign) => (/\p{Nd}/u.test(sign) ? valueOf(sign) : sign));

const number = String.raw`(\d+(?:[.,]\d+)?)`;
const degrees = new RegExp(String.raw`^([A-Z])?\s*([+-])?\s*${number}\s*(?:°\s*(?:${number}\s*['’′]\s*(?:${number}\s*(?:["”]|''|′′)\s*)?)?)?([A-Z])?$`);
const parse = (part: string | undefined): number => Number((part ?? "0").replace(",", "."));

/** Degrees such as "48.8584", "48,8584", "33.8688° S" or "48°51'30.2"N"; null for everything that is none. */
export function readDegrees(text: string, [plus, minus]: readonly [string, string]): number | null {
  const found = degrees.exec(plainFigures(text).trim().toUpperCase());
  if (!found) return null;
  const [, before, sign, whole, minutes, seconds, after] = found;
  const side = before ?? after;
  if ((before && after) || (side && side !== plus && side !== minus)) return null;
  if (parse(minutes) >= 60 || parse(seconds) >= 60) return null;
  const value = parse(whole) + parse(minutes) / 60 + parse(seconds) / 3600;
  return sign === "-" || side === minus ? -value : value;
}
