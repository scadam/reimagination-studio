/**
 * Text measured as Office lays it out, without a browser: the advance widths of Calibri (regular, bold, italic and bold italic), the
 * font the output kit writes every workbook and document in, with line breaking. The movie draws a workbook's cells and a document's
 * pages as SVG text at the positions measured here, each line stretched to its measured width, so the pages look the same whatever
 * fonts the machine that makes the movie, or the one that plays it, has.
 */

/** The characters the width table covers, in its order. */
const CHARS = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~\u00a0\u00a1\u00a2\u00a3\u00a4\u00a5\u00a6\u00a7\u00a8\u00a9\u00aa\u00ab\u00ac\u00ad\u00ae\u00af\u00b0\u00b1\u00b2\u00b3\u00b4\u00b5\u00b6\u00b7\u00b8\u00b9\u00ba\u00bb\u00bc\u00bd\u00be\u00bf\u00c0\u00c1\u00c2\u00c3\u00c4\u00c5\u00c6\u00c7\u00c8\u00c9\u00ca\u00cb\u00cc\u00cd\u00ce\u00cf\u00d0\u00d1\u00d2\u00d3\u00d4\u00d5\u00d6\u00d7\u00d8\u00d9\u00da\u00db\u00dc\u00dd\u00de\u00df\u00e0\u00e1\u00e2\u00e3\u00e4\u00e5\u00e6\u00e7\u00e8\u00e9\u00ea\u00eb\u00ec\u00ed\u00ee\u00ef\u00f0\u00f1\u00f2\u00f3\u00f4\u00f5\u00f6\u00f7\u00f8\u00f9\u00fa\u00fb\u00fc\u00fd\u00fe\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac\u2122\u2190\u2192\u2191\u2193\u25b2\u25bc\u2713\u2714\u2264\u2265\u2212\u2009\u200b\u2030\u0152\u0153\u0160\u0161\u017d\u017e\u0178\u2032\u2033\u2248\u2260\u221e\u2010\u2011\u25cf\u25cb\u25a0\u2610\u2611\u2612';
/** Widths in thousandths of an em, two base-36 digits a character ("zz" where the font has no glyph). */
const WIDTHS = {
  calibri: '6a92b5due3jviy658f8fdudu6y8i70aqe3e3e3e3e3e3e3e3e3e37g7gdududucvoug3f4eth3dkcrhjhb708vegbonrhyieedipf3crdjhufroqefdjd08jaq8jdudu83dbelbreldu8hd3el6d6ncn6dm7elenelel9pav9belckjvc1claz8qcs8qdu6a92due3due3duduaxn6b6e8du8ie3ay9fdu9c9a84faga708j6ubqe8hoinircvg3g3g3g3g3g3l7etdkdkdkdk70707070hdhyieieieieieduighuhuhuhudjedendbdbdbdbdbdblhbrdudududu6d6d6d6delelenenenenenduepelelelelclelcldup56y6ybmbmduj6e3jlp5p5p5p5zzzzzzzzdududu5k00suo3nmcravd0azdj65b4dudunp8izzgsfazzzzzzzz',
  calibrib: '6a92c6due3k9jl6h8o8odudu768i7fbye3e3e3e3e3e3e3e3e3e37o7odududucvoyguflephidkcrhphj7f97f7broaibisesj2fnd5dri5gfp6fbegda91by91dudu8cdqexbmexdz8sd6ex6u73dc6umlexeyexex9vb39nexd5kpcrd6b19kd79kdu6a92due3due3dudubjn6bkezdu8ie3au9idu9e9c8dfngm7g8f70c3eziaj7jicvguguguguguguljepdkdkdkdk7f7f7f7fhribisisisisisduixi5i5i5i5egesffdqdqdqdqdqdqljbmdzdzdzdz6u6u6u6uexexeyeyeyeyeyduf4exexexexd6exd6dup57676c3c3dujre3k0p5p5p5p5zzzzzzzzdududu5k00tioanfd5b3dab1eg5ybcduduna8izzgsfazzzzzzzz',
  calibrii: '6a92b5due3jviy658f8fdudu6y8i70ase3e3e3e3e3e3e3e3e3e37g7gdududucvoug3f4eih3dkcrhjhb708vegbonrhxi6edigf3ckdjhufroqefdjd08jao8jdudu83eaeabkeada8heaea6d6ncn6dlzeae9eaea9jat9beacejvc1cfaz8qcs8qdu6a92due3due3duduaxn6bze8du8ie3ay9fdu9c9a84eyga708j6ubqe8hoinircvg3g3g3g3g3g3l7eidkdkdkdk70707070hdhxi6i6i6i6i6duiahuhuhuhudjedeneaeaeaeaeaeakybkdadadada6d6d6d6deleae9e9e9e9e9duepeaeaeaeacfeacfdup56y6ybmbmduj6e3jlp5p5p5p5zzzzzzzzdududu5k00suo3mmckatd0azdj65b4dudunp8izzgsfazzzzzzzz',
  calibriz: '6a92c6due3k9jl6h8o8odudu768i7fc2e3e3e3e3e3e3e3e3e3e37o7odududucvoyguflefhidkcrhphj7f97f7broai8ikesitfncxdri5gfp7fbegda91bt91dudu8ceoeobgeodn8seoen6u73dc6umceneneoeo9say9nend1kpcrd2b19kd79kdu6a92due3due3dudubjn6c9ezdu8ie3au9idu9e9c8dfegm7g8f70c3eziaj7jicvguguguguguguljefdkdkdkdk7f7f7f7fhri8ikikikikikduiti5i5i5i5egesffeoeoeoeoeoeol8bgdndndndn6u6u6u6uexenenenenenenduf4enenenend2eod2dup57676c3c3dujre3k0p5p5p5p5zzzzzzzzdududu5k00tioampcxaydab1eg5yazduduna8izzgsfazzzzzzzz',
};

type Face = 'calibri' | 'calibrib' | 'calibrii' | 'calibriz';
const tables = new Map<Face, Map<string, number>>();
function table(face: Face): Map<string, number> {
  let t = tables.get(face);
  if (!t) {
    t = new Map();
    const s = WIDTHS[face];
    let i = 0;
    for (const ch of CHARS) {
      const code = s.slice(i * 2, i * 2 + 2);
      if (code !== 'zz') t.set(ch, parseInt(code, 36) / 1000);
      i++;
    }
    tables.set(face, t);
  }
  return t;
}

/** Calibri's vertical metrics, in ems: the ascent and descent Office places a line by, and the line they make together. */
export const CALIBRI = { ascent: 1950 / 2048, descent: 550 / 2048, line: 2500 / 2048 };

/** How a run of text is set: its size in points, weight, slant, and any space added after each character (in points). */
export type TextStyle = { size: number; bold?: boolean; italic?: boolean; spacing?: number };

const faceOf = (s: TextStyle): Face => (s.bold ? (s.italic ? 'calibriz' : 'calibrib') : s.italic ? 'calibrii' : 'calibri');

/** The width of a character in ems; a character Calibri lacks takes a symbol font's usual width. */
function charWidth(ch: string, face: Face): number {
  const w = table(face).get(ch);
  if (w !== undefined) return w;
  if (/\s/.test(ch)) return table(face).get(' ')!;
  return /[\u25a0-\u27bf]/.test(ch) ? 0.75 : 0.55;
}

/** The width of a string set in a style, in points. */
export function textWidth(text: string, style: TextStyle): number {
  const face = faceOf(style);
  let w = 0, n = 0;
  for (const ch of text) { w += charWidth(ch, face); n++; }
  return w * style.size + (style.spacing ? style.spacing * n : 0);
}

/** A piece of a line: text in one style, with whatever the caller attaches to it (its colour, its underline). */
export type Piece<T> = { text: string; style: TextStyle; data: T };
/** One laid-out line: its pieces and their width, with the line's largest ascent and descent in points. */
export type Line<T> = { pieces: (Piece<T> & { x: number; width: number })[]; width: number; ascent: number; descent: number };

type Token<T> = { text: string; style: TextStyle; data: T; space: boolean; width: number };

/** The runs cut into words and the spaces between them, keeping each run's style; a hyphen between letters ends a word, as Office breaks after one. */
function tokens<T>(runs: Piece<T>[]): Token<T>[] {
  const out: Token<T>[] = [];
  const push = (text: string, r: Piece<T>, space: boolean) => out.push({ text, style: r.style, data: r.data, space, width: textWidth(text, r.style) });
  for (const r of runs) {
    for (const part of r.text.match(/\s+|\S+/g) ?? []) {
      if (/^\s/.test(part)) { push(part, r, true); continue; }
      let start = 0;
      for (let i = 1; i < part.length - 1; i++) {
        if (part[i] === '-' && /\p{L}/u.test(part[i - 1]) && /\p{L}/u.test(part[i + 1])) { push(part.slice(start, i + 1), r, false); start = i + 1; }
      }
      push(part.slice(start), r, false);
    }
  }
  return out;
}

/**
 * Lays runs of text out in lines no wider than `width` points, breaking at spaces and after hyphens, and inside a word only when it
 * is longer than a line. A line break in the text ("\n") starts a new line. Spaces at the end of a line take no room.
 */
export function layoutLines<T>(runs: Piece<T>[], width: number, wrap = true): Line<T>[] {
  const paragraphs: Piece<T>[][] = [[]];
  for (const r of runs) {
    const parts = r.text.replace(/\r\n?/g, '\n').split('\n');
    parts.forEach((p, i) => {
      if (i > 0) paragraphs.push([]);
      if (p) paragraphs[paragraphs.length - 1].push({ ...r, text: p });
    });
  }
  const lines: Line<T>[] = [];
  for (const para of paragraphs) {
    const toks = tokens(para);
    let cur: Token<T>[] = [];
    let w = 0;
    const flush = () => {
      while (cur.length && cur[cur.length - 1].space) cur.pop();
      lines.push(finish(cur, para[0]?.style ?? runs[0]?.style ?? { size: 11 }));
      cur = []; w = 0;
    };
    for (const t of toks) {
      if (t.space) { if (cur.length) { cur.push(t); w += t.width; } continue; }
      if (!wrap || w + t.width <= width + 0.01 || !cur.length) {
        if (wrap && !cur.length && t.width > width + 0.01) {
          // A word longer than the line is cut where it fills the line.
          let rest = t.text;
          while (rest) {
            let n = 1;
            while (n < rest.length && textWidth(rest.slice(0, n + 1), t.style) <= width) n++;
            const piece = rest.slice(0, n);
            rest = rest.slice(n);
            cur.push({ ...t, text: piece, width: textWidth(piece, t.style) });
            if (rest) flush();
            else w = cur.reduce((s, x) => s + x.width, 0);
          }
          continue;
        }
        cur.push(t); w += t.width;
        continue;
      }
      flush();
      cur.push(t); w = t.width;
    }
    flush();
  }
  return lines;
}

/** A line's tokens joined into pieces of one style each, placed from x = 0. */
function finish<T>(toks: Token<T>[], fallback: TextStyle): Line<T> {
  const pieces: Line<T>['pieces'] = [];
  let x = 0;
  for (const t of toks) {
    const last = pieces[pieces.length - 1];
    if (last && last.style === t.style && last.data === t.data) { last.text += t.text; last.width += t.width; }
    else pieces.push({ text: t.text, style: t.style, data: t.data, x, width: t.width });
    x += t.width;
  }
  const styles = pieces.length ? pieces.map((p) => p.style) : [fallback];
  return {
    pieces, width: x,
    ascent: Math.max(...styles.map((s) => s.size * CALIBRI.ascent)),
    descent: Math.max(...styles.map((s) => s.size * CALIBRI.descent)),
  };
}
