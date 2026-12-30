/**
 * A tiny, safe arithmetic language for case drivers: numbers, driver ids, + - * / ^,
 * parentheses, and min/max/round/abs/if. No eval, no property access.
 */
type Token = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = /^(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
    if (num) { out.push({ t: 'num', v: Number(num[0]) }); i += num[0].length; continue; }
    const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
    if (id) { out.push({ t: 'id', v: id[0] }); i += id[0].length; continue; }
    const two = src.slice(i, i + 2);
    if (['>=', '<=', '==', '!='].includes(two)) { out.push({ t: 'op', v: two }); i += 2; continue; }
    if ('+-*/^(),<>%'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    throw new Error(`Unexpected "${c}" in formula.`);
  }
  return out;
}

/** Finds a driver's value by its id; null when it is blank, which leaves the formula's result blank too. */
export type Lookup = (id: string) => number | null;

const FUNCS: Record<string, (args: number[]) => number> = {
  min: (a) => Math.min(...a),
  max: (a) => Math.max(...a),
  round: (a) => (a.length > 1 ? Math.round(a[0] * 10 ** a[1]) / 10 ** a[1] : Math.round(a[0])),
  abs: (a) => Math.abs(a[0]),
  if: (a) => (a[0] ? a[1] : a[2] ?? 0),
};

/** Evaluate; returns null when any referenced value is missing (blank stays blank). */
export function evaluate(formula: string, lookup: Lookup): number | null {
  const tokens = tokenize(formula);
  let pos = 0;
  let missing = false;
  const peek = () => tokens[pos];
  const take = (v?: string) => {
    const tok = tokens[pos];
    if (!tok || (v && !(tok.t === 'op' && tok.v === v))) throw new Error(`Expected ${v ?? 'a value'} in formula.`);
    pos++;
    return tok;
  };
  const primary = (): number => {
    const tok = peek();
    if (!tok) throw new Error('Formula ends early.');
    if (tok.t === 'num') { pos++; return tok.v; }
    if (tok.t === 'op' && tok.v === '(') { pos++; const v = compare(); take(')'); return v; }
    if (tok.t === 'op' && tok.v === '-') { pos++; return -power(); }
    if (tok.t === 'op' && tok.v === '+') { pos++; return power(); }
    if (tok.t === 'id') {
      pos++;
      const next = peek();
      if (next?.t === 'op' && next.v === '(') {
        const fn = FUNCS[tok.v.toLowerCase()];
        if (!fn) throw new Error(`Unknown function ${tok.v}.`);
        pos++;
        const args: number[] = [];
        if (!(peek()?.t === 'op' && (peek() as { v: string }).v === ')')) {
          args.push(compare());
          while (peek()?.t === 'op' && (peek() as { v: string }).v === ',') { pos++; args.push(compare()); }
        }
        take(')');
        return fn(args);
      }
      const value = lookup(tok.v);
      if (value === null || !Number.isFinite(value)) { missing = true; return 0; }
      return value;
    }
    throw new Error(`Unexpected "${tok.v}" in formula.`);
  };
  const power = (): number => {
    const base = primary();
    if (peek()?.t === 'op' && (peek() as { v: string }).v === '^') { pos++; return base ** power(); }
    return base;
  };
  const term = (): number => {
    let v = power();
    while (peek()?.t === 'op' && ['*', '/', '%'].includes((peek() as { v: string }).v)) {
      const op = (take() as { v: string }).v;
      const r = power();
      v = op === '*' ? v * r : op === '/' ? (r === 0 ? NaN : v / r) : v % r;
    }
    return v;
  };
  const sum = (): number => {
    let v = term();
    while (peek()?.t === 'op' && ['+', '-'].includes((peek() as { v: string }).v)) {
      const op = (take() as { v: string }).v;
      v = op === '+' ? v + term() : v - term();
    }
    return v;
  };
  const compare = (): number => {
    const left = sum();
    const tok = peek();
    if (tok?.t === 'op' && ['>', '<', '>=', '<=', '==', '!='].includes(tok.v)) {
      pos++;
      const right = sum();
      switch (tok.v) {
        case '>': return Number(left > right);
        case '<': return Number(left < right);
        case '>=': return Number(left >= right);
        case '<=': return Number(left <= right);
        case '==': return Number(left === right);
        default: return Number(left !== right);
      }
    }
    return left;
  };
  const value = compare();
  if (pos < tokens.length) throw new Error('Unexpected text at the end of the formula.');
  if (missing || !Number.isFinite(value)) return null;
  return value;
}

/** The driver ids a formula refers to, in order (function names left out); none when the formula cannot be read. */
export function referencedIds(formula: string): string[] {
  try {
    const tokens = tokenize(formula);
    return tokens.filter((t, i) => t.t === 'id' && !(tokens[i + 1]?.t === 'op' && (tokens[i + 1] as { v: string }).v === '(')).map((t) => (t as { v: string }).v);
  } catch {
    return [];
  }
}
