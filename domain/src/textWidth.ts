/**
 * The width of text in Helvetica, worked out without a screen, so the lead sheet can place its own lines.
 * The numbers are the standard Helvetica widths for the characters from space to ~, in 1/1000 of the font size.
 * The sheet also gives each width to the printer as `textLength`, so a phone with another font keeps the same layout.
 */
const REGULAR = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
const OTHER: Record<string, number> = { '‘': 222, '’': 222, '“': 333, '”': 333, '–': 556, '—': 1000, '…': 1000, '©': 737, '·': 278, '♭': 500, '♯': 556, '×': 584, '\u00a0': 278 };
/** Menlo and Courier-like fonts: every character has the same width. */
export const MONO_WIDTH = 0.602;

function charWidth(char: string, table: readonly number[]): number {
  const known = table[char.codePointAt(0)! - 32] ?? OTHER[char];
  if (known !== undefined) return known;
  const base = char.normalize('NFD')[0]!;
  if (base !== char) return charWidth(base, table);
  if (/\p{M}|\p{Cf}/u.test(char)) return 0;
  return char.codePointAt(0)! >= 0x1100 ? 1000 : 600;
}

export function textWidth(text: string, size: number, bold = false): number {
  const table = bold ? BOLD : REGULAR;
  let sum = 0;
  for (const char of text) sum += charWidth(char, table);
  return (sum * size) / 1000;
}
