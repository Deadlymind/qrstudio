/** About how many pixels a letter takes in the page's face at 13 px. */
const letterWidth = (letter: string): number => {
  if (/\p{Mn}/u.test(letter)) return 0;
  if (/[\u3040-\u9fff\uac00-\ud7af]/.test(letter)) return 13;
  if (/[\u0900-\u0dff]/.test(letter)) return /\p{Mc}/u.test(letter) ? 4.5 : 9;
  if (/[ijlıíîïIіїь'’.]/.test(letter)) return 4.2;
  if (/[frtгт]/.test(letter)) return 5.6;
  if (/[mwмшщжюфыMWМШЩЖЮФ]/.test(letter)) return 11;
  return /\p{Lu}/u.test(letter) ? 9 : 7.6;
};

/** Chinese and Japanese may be broken anywhere, but this many characters should stay together, and so should a word in katakana. */
const together = 6;
const parts = (word: string): string[] => (/[\u3040-\u9fff]/.test(word) ? [word.slice(0, together), ...(word.match(/[\u30a0-\u30ff]+/g) ?? [])] : [word]);

const girth = (word: string): number => [...word].reduce((sum, letter) => sum + letterWidth(letter), 0);

/** About how wide the longest word of some labels is at 13 px. Known before anything is drawn, so nothing has to move afterwards. */
export const longestWord = (labels: readonly string[]): number => Math.ceil(Math.max(0, ...labels.flatMap((label) => label.split(/[\s-]+/)).flatMap(parts).map(girth)));
