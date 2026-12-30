import { visualLength } from '@/lib/diagram/layout';
import { sentencePrefixes } from '@/lib/text-fit';

// Advance widths of Segoe UI in em, measured in Edge, for ASCII and the punctuation the deck uses.
const GLYPHS = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~‘’“”–—…·→✓▣';
const REGULAR = [
  0.274, 0.284, 0.392, 0.591, 0.539, 0.818, 0.8, 0.23, 0.302, 0.302, 0.417, 0.684, 0.217, 0.4, 0.217, 0.39, 0.539, 0.539, 0.539, 0.539,
  0.539, 0.539, 0.539, 0.539, 0.539, 0.539, 0.217, 0.217, 0.684, 0.684, 0.684, 0.448, 0.955, 0.645, 0.573, 0.619, 0.701, 0.506, 0.488,
  0.686, 0.71, 0.266, 0.357, 0.58, 0.471, 0.898, 0.748, 0.754, 0.56, 0.754, 0.598, 0.531, 0.524, 0.687, 0.621, 0.934, 0.59, 0.553, 0.57,
  0.302, 0.379, 0.302, 0.684, 0.415, 0.268, 0.509, 0.588, 0.462, 0.589, 0.523, 0.313, 0.589, 0.566, 0.242, 0.242, 0.497, 0.242, 0.861,
  0.566, 0.586, 0.588, 0.589, 0.348, 0.424, 0.339, 0.566, 0.479, 0.723, 0.459, 0.484, 0.452, 0.302, 0.239, 0.302, 0.684, 0.229, 0.229,
  0.377, 0.377, 0.5, 1, 0.733, 0.217, 0.863, 0.749, 0.835,
];
const BOLD = [
  0.276, 0.327, 0.493, 0.592, 0.575, 0.867, 0.85, 0.293, 0.369, 0.369, 0.455, 0.707, 0.271, 0.404, 0.271, 0.443, 0.575, 0.575, 0.575, 0.575,
  0.575, 0.575, 0.575, 0.575, 0.575, 0.575, 0.271, 0.271, 0.707, 0.707, 0.707, 0.438, 0.954, 0.703, 0.641, 0.624, 0.737, 0.532, 0.52,
  0.711, 0.766, 0.317, 0.445, 0.649, 0.511, 0.957, 0.79, 0.758, 0.614, 0.758, 0.653, 0.561, 0.586, 0.723, 0.667, 1.005, 0.655, 0.607,
  0.607, 0.369, 0.436, 0.369, 0.707, 0.415, 0.314, 0.538, 0.62, 0.48, 0.619, 0.541, 0.383, 0.619, 0.602, 0.284, 0.284, 0.559, 0.284,
  0.916, 0.605, 0.611, 0.62, 0.619, 0.398, 0.44, 0.389, 0.605, 0.542, 0.797, 0.552, 0.538, 0.479, 0.369, 0.326, 0.369, 0.707, 0.29, 0.29,
  0.493, 0.493, 0.5, 1, 0.912, 0.271, 0.863, 0.749, 0.855,
];
const regular = new Map([...GLYPHS].map((ch, i) => [ch, REGULAR[i]]));
const bold = new Map([...GLYPHS].map((ch, i) => [ch, BOLD[i]]));
/** The widths match PowerPoint's to within a fraction of a percent; a little room on every line covers the rest. */
const SLACK = 0.98;

/** Width of a text in em: measured glyphs, accented letters as their base letter, Chinese and Japanese a full em. */
export function emWidth(text: string, isBold = false): number {
  const table = isBold ? bold : regular;
  let n = 0;
  for (const ch of text) {
    const known = table.get(ch);
    if (known !== undefined) n += known;
    else if (visualLength(ch) > 1) n += 1;
    else n += table.get(ch.normalize('NFD')[0]) ?? 0.6;
  }
  return n;
}

const tidy = (text: string) => text.trim().replace(/\s+/g, ' ');
const breaksAnywhere = (text: string) => visualLength(text) !== [...text].length;

/** The lines PowerPoint makes of a text in a box w inches wide: word by word, or anywhere in Chinese and Japanese. */
export function wrapRows(text: string, w: number, size: number, isBold = false): string[] {
  const t = tidy(text);
  if (!t) return [''];
  const cap = ((w * 72) / size) * SLACK;
  const fits = (s: string) => emWidth(s, isBold) <= cap;
  const rows: string[] = [];
  let cur = '';
  const add = (unit: string, joiner: string) => {
    const next = cur ? cur + joiner + unit : unit;
    if (!cur || fits(next)) cur = next;
    else { rows.push(cur); cur = unit; }
  };
  if (breaksAnywhere(t)) for (const ch of t) add(ch, '');
  else for (const word of t.split(' ')) add(word, ' ');
  rows.push(cur);
  // A word wider than the box breaks inside itself.
  return rows.flatMap((row) => {
    if (fits(row)) return [row];
    const parts: string[] = [];
    let part = '';
    for (const ch of row) {
      if (part && !fits(part + ch)) { parts.push(part); part = ch; } else part += ch;
    }
    return part ? [...parts, part] : parts;
  });
}

/**
 * The last resort for a label that does not fit even at the smallest size: shortened at a word (in Chinese and Japanese, at a character)
 * to fit `lines` lines, ending with an ellipsis. Only for purely visual labels, whose full text the caller keeps (the deck's speaker notes).
 */
export function shortenRows(text: string, w: number, size: number, lines: number, isBold = false): { text: string; lines: number } {
  const t = tidy(text);
  const rows = wrapRows(t, w, size, isBold);
  const n = Math.max(1, lines);
  if (rows.length <= n) return { text: t, lines: rows.length };
  const anywhere = breaksAnywhere(t);
  const joiner = anywhere ? '' : ' ';
  const cap = ((w * 72) / size) * SLACK;
  const rest = rows.slice(n - 1).join(joiner);
  let last = '';
  for (const unit of anywhere ? [...rest] : rest.split(' ')) {
    const next = anywhere || !last ? last + unit : `${last} ${unit}`;
    if (emWidth(`${next}…`, isBold) > cap) break;
    last = next;
  }
  // One word longer than the line is shortened inside itself.
  if (!last) for (const ch of rest) { if (emWidth(`${last}${ch}…`, isBold) > cap) break; last += ch; }
  return { text: [...rows.slice(0, n - 1), `${last.replace(/[\s,;:·–—-]+$/u, '')}…`].join(joiner), lines: n };
}

/**
 * The text as it wraps into at most `lines` lines, never cut off mid-sentence and never ended with an ellipsis: the whole text when it
 * fits, else its leading whole sentences. When even the first sentence needs more lines it is kept whole and `lines` says how many it
 * takes, so the caller can make it smaller or give it room. `whole` is false when sentences were left out.
 */
export function fitRows(text: string, w: number, size: number, lines: number, isBold = false): { text: string; lines: number; whole: boolean } {
  const t = tidy(text);
  const rows = wrapRows(t, w, size, isBold);
  if (rows.length <= Math.max(1, lines)) return { text: t, lines: rows.length, whole: true };
  const prefixes = sentencePrefixes(t);
  let kept = '';
  for (const p of prefixes) {
    if (wrapRows(p, w, size, isBold).length > Math.max(1, lines)) break;
    kept = p;
  }
  const out = kept || prefixes[0] || t;
  return { text: out, lines: wrapRows(out, w, size, isBold).length, whole: out === t };
}
