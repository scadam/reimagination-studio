import type JSZip from 'jszip';

/**
 * A workbook read for people and models who need to understand how it works, not only what it shows: its sheets (hidden and very
 * hidden ones too), the formulas behind the figures (each distinct formula once, with the cells it fills), defined names, tables,
 * validation lists, links to other workbooks, what-if data tables, pivot tables, queries and macros, then every sheet's values with
 * dates written as dates. Bounded throughout: uploads are untrusted.
 */

/** The version of this reading: evidence read by an older one is read again (lib/evidence.ts). */
export const WORKBOOK_READER = 2;

const MAX_FORMULA_GROUPS = 60;
const MAX_FORMULA_CHARS = 1_000;
const MAX_NAMES = 80;

type Attrs = Record<string, string>;
type SheetInfo = { name: string; file: string; state: 'visible' | 'hidden' | 'veryHidden'; kind: 'worksheet' | 'chartsheet' };
type Group = { formula: string; count: number; top: number; bottom: number; left: number; right: number };

function decode(value: string): string {
  return value
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&');
}

const attrs = (tag: string): Attrs => Object.fromEntries([...tag.matchAll(/([\w:.-]+)="([^"]*)"/g)].map((m) => [m[1], decode(m[2])]));
const elements = (xml: string, name: string) => [...xml.matchAll(new RegExp(`<${name}\\b[^>]*?(?:/>|>[\\s\\S]*?</${name}>)`, 'g'))].map((m) => m[0]);
const openTag = (element: string) => element.match(/^<[^>]*>/)?.[0] ?? '';
const inner = (element: string) => element.replace(/^<[^>]*>/, '').replace(/<\/[^>]+>$/, '');
const textOf = (xml: string) => decode((xml.match(/<t\b[^>]*>([\s\S]*?)<\/t>/g) ?? []).map((t) => t.replace(/<[^>]+>/g, '')).join(''));

/** The column of a cell reference such as B7 or $AA$3, counting from 0 for A. */
export function colIndex(ref: string): number {
  const letters = ref.match(/^\$?([A-Z]+)/)?.[1] ?? 'A';
  let n = 0;
  for (const c of letters) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}
const colName = (i: number): string => (i < 0 ? '' : colName(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));
const rowOf = (ref: string) => Number(ref.match(/(\d+)$/)?.[1] ?? 0);

/** A part's path from the folder of the part that points to it. */
function resolve(base: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/').filter(Boolean);
  for (const step of target.split('/')) {
    if (step === '..') parts.pop();
    else if (step !== '.') parts.push(step);
  }
  return parts.join('/');
}

/** The relationships of a part, by id: their type (the last word of it), target part and whether it points outside the package. */
async function relsOf(zip: JSZip, part: string): Promise<Map<string, { type: string; target: string; external: boolean }>> {
  const folder = part.split('/').slice(0, -1).join('/');
  const file = `${folder ? `${folder}/` : ''}_rels/${part.split('/').pop()}.rels`;
  const xml = (await zip.file(file)?.async('string')) ?? '';
  const out = new Map<string, { type: string; target: string; external: boolean }>();
  for (const r of elements(xml, 'Relationship')) {
    const a = attrs(r);
    const external = a.TargetMode === 'External';
    out.set(a.Id, { type: (a.Type ?? '').split('/').pop() ?? '', target: external ? a.Target : resolve(folder, a.Target ?? ''), external });
  }
  return out;
}

/** Which cell styles show a date or time, from the number formats in styles.xml. */
async function dateStyles(zip: JSZip): Promise<Set<number>> {
  const xml = (await zip.file('xl/styles.xml')?.async('string')) ?? '';
  const custom = new Map(elements(xml, 'numFmt').map((e) => { const a = attrs(e); return [Number(a.numFmtId), a.formatCode ?? ''] as const; }));
  const isDate = (id: number) => {
    if ((id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58)) return true;
    const code = (custom.get(id) ?? '').replace(/"[^"]*"|\\.|\[[^\]]*\]/g, '');
    return /[dy]/i.test(code) || (/h/i.test(code) && /[ms]/i.test(code));
  };
  const xfs = xml.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)?.[0] ?? '';
  const out = new Set<number>();
  elements(xfs, 'xf').forEach((e, i) => { if (isDate(Number(attrs(openTag(e)).numFmtId ?? 0))) out.add(i); });
  return out;
}

function serialDate(serial: number, date1904: boolean): string {
  if (!Number.isFinite(serial) || serial < 0 || serial > 2_958_465) return String(serial);
  const ms = Math.round((serial + (date1904 ? 1462 : 0)) * 86_400_000) + Date.UTC(1899, 11, 30);
  const iso = new Date(ms).toISOString();
  return serial % 1 ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : iso.slice(0, 10);
}

/** Text inside a formula that is never a cell reference: strings, quoted sheet names and table references such as Table1[[#This Row],[Q4 E5]]. */
const LITERALS = /"(?:[^"]|"")*"|'(?:[^']|'')*'|\[(?:[^[\]]|\[[^[\]]*\])*\]/g;

/** A formula with its relative references written from the cell's point of view, so copies of one formula group together. */
function pattern(formula: string, row: number, col: number): string {
  const strings: string[] = [];
  const bare = formula.replace(LITERALS, (s) => `\u0000${strings.push(s) - 1}\u0000`);
  const rel = bare.replace(/(^|[^A-Za-z0-9_.$])(\$?)([A-Z]{1,3})(\$?)(\d{1,7})(?![A-Za-z0-9_(])/g, (_m, pre: string, cAbs: string, c: string, rAbs: string, r: string) => {
    const cc = cAbs ? `C${colIndex(c) + 1}` : `C[${colIndex(c) - col}]`;
    const rr = rAbs ? `R${r}` : `R[${Number(r) - row}]`;
    return `${pre}${rr}${cc}`;
  });
  return rel.replace(/\u0000(\d+)\u0000/g, (_, i: string) => strings[Number(i)]);
}

/** Where a group of cells is: one range when they fill it, else its bounding range and how many cells. */
function where(g: Group): string {
  const box = g.top === g.bottom && g.left === g.right ? `${colName(g.left)}${g.top}` : `${colName(g.left)}${g.top}:${colName(g.right)}${g.bottom}`;
  const full = (g.bottom - g.top + 1) * (g.right - g.left + 1) === g.count;
  return full ? (g.count > 1 ? `${box} (${g.count} cells)` : box) : `${g.count} cells in ${box}`;
}

function widen(g: Group, row: number, col: number): void {
  g.count++;
  g.top = Math.min(g.top, row); g.bottom = Math.max(g.bottom, row);
  g.left = Math.min(g.left, col); g.right = Math.max(g.right, col);
}

const clean = (s: string) => s.replace(/[\t\n\r]+/g, ' ');

/**
 * Reads an opened workbook as text (see the top of this file): its structure and formulas first, then each sheet's values, at most
 * `rowsPerSheet` rows a sheet, with `chars` shared fairly between the sheets; partial when rows were left out.
 */
export async function readWorkbook(zip: JSZip, limits: { rowsPerSheet: number; chars?: number }): Promise<{ text: string; partial: boolean }> {
  const read = async (name: string) => (await zip.file(name)?.async('string')) ?? '';
  const workbook = await read('xl/workbook.xml');
  const rels = await relsOf(zip, 'xl/workbook.xml');
  const date1904 = /<workbookPr\b[^>]*date1904="(1|true)"/.test(workbook);
  const shared = elements(await read('xl/sharedStrings.xml'), 'si').map(textOf);
  const dates = await dateStyles(zip);

  const sheets: SheetInfo[] = elements(workbook.match(/<sheets\b[\s\S]*?<\/sheets>/)?.[0] ?? '', 'sheet').map((e) => {
    const a = attrs(e);
    const rel = rels.get(a['r:id'] ?? '');
    const state = a.state === 'hidden' ? 'hidden' : a.state === 'veryHidden' ? 'veryHidden' : 'visible';
    return { name: a.name ?? '', file: rel?.target ?? '', state, kind: rel?.type === 'chartsheet' ? 'chartsheet' : 'worksheet' };
  });
  const sheetName = (i: number) => sheets[i]?.name ?? `sheet ${i + 1}`;

  // Links to other workbooks, in the order formulas number them: [1], [2]…
  const links: { index: number; target: string; sheets: string[]; uses: number; example?: string }[] = [];
  const refs = elements(workbook.match(/<externalReferences\b[\s\S]*?<\/externalReferences>/)?.[0] ?? '', 'externalReference');
  for (const [i, e] of refs.entries()) {
    const part = rels.get(attrs(e)['r:id'] ?? '')?.target ?? '';
    const xml = await read(part);
    const own = await relsOf(zip, part);
    const book = attrs(openTag(elements(xml, 'externalBook')[0] ?? ''));
    const path = own.get(book['r:id'] ?? '')?.target ?? '';
    let target = path;
    try { target = decodeURIComponent(path); } catch { /* left as written */ }
    links.push({ index: i + 1, target: target || '(no path recorded)', sheets: elements(xml, 'sheetName').map((s) => attrs(s).val ?? '').filter(Boolean), uses: 0 });
  }

  const names = elements(workbook.match(/<definedNames\b[\s\S]*?<\/definedNames>/)?.[0] ?? '', 'definedName').map((e) => {
    const a = attrs(openTag(e));
    return { name: a.name ?? '', scope: a.localSheetId !== undefined ? sheetName(Number(a.localSheetId)) : '', hidden: a.hidden === '1' || a.hidden === 'true', value: decode(inner(e)) };
  }).filter((n) => n.name && !/^_xlnm\._FilterDatabase$/.test(n.name));

  // Pivot caches: where each pivot table's data comes from.
  const caches = new Map<string, string>();
  for (const e of elements(workbook.match(/<pivotCaches\b[\s\S]*?<\/pivotCaches>/)?.[0] ?? '', 'pivotCache')) {
    const a = attrs(e);
    const xml = await read(rels.get(a['r:id'] ?? '')?.target ?? '');
    const src = attrs(openTag(elements(xml, 'worksheetSource')[0] ?? ''));
    const conn = attrs(openTag(elements(xml, 'cacheSource')[0] ?? ''));
    caches.set(a.cacheId ?? '', src.name ? src.name : src.ref ? `${src.sheet ? `${src.sheet}!` : ''}${src.ref}` : conn.connectionId ? `connection ${conn.connectionId}` : 'an external source');
  }

  const lines: string[] = [];
  const formulaText: string[] = [];
  const valueSheets: { name: string; label: string; rows: string[]; total: number }[] = [];
  let partial = false;
  let formulas = 0;
  const errors: string[] = [];
  const tables: string[] = [];
  const validations: string[] = [];
  const dataTables: string[] = [];
  const pivots: string[] = [];
  let notes = 0;
  const noteSamples: string[] = [];

  for (const sheet of sheets) {
    const label = sheet.state === 'visible' ? 'visible' : sheet.state === 'hidden' ? 'hidden' : 'very hidden';
    if (sheet.kind === 'chartsheet' || !sheet.file) { lines.push(`- ${sheet.name}: ${label} · a chart sheet`); continue; }
    const xml = await read(sheet.file);
    const own = await relsOf(zip, sheet.file);
    const dimension = attrs(openTag(elements(xml, 'dimension')[0] ?? '')).ref ?? '';
    const groups = new Map<string, Group>();
    /** Shared formulas: the group each one's text went into, and copies met before their text. */
    const sharedKey = new Map<string, string>();
    const pending = new Map<string, Array<[number, number]>>();
    let sheetFormulas = 0, values = 0, hiddenRows = 0, rowCount = 0;
    const rows: string[] = [];
    for (const row of elements(xml, 'row')) {
      if (/\bhidden="(1|true)"/.test(openTag(row))) hiddenRows++;
      const cells: string[] = [];
      for (const c of elements(row, 'c')) {
        const a = attrs(openTag(c));
        const ref = a.r ?? '';
        const r = rowOf(ref), col = colIndex(ref);
        const f = c.match(/<f\b[^>]*?(?:\/>|>[\s\S]*?<\/f>)/)?.[0];
        if (f) {
          const fa = attrs(openTag(f));
          const body = decode(inner(f.endsWith('/>') ? '' : f)).trim();
          if (fa.t === 'dataTable') {
            dataTables.push(`${sheet.name}!${fa.ref ?? ref} (${fa.dt2D === '1' ? `two inputs: row ${fa.r1 ?? '?'}, column ${fa.r2 ?? '?'}` : `one input: ${fa.r1 ?? '?'} (${fa.dtr === '1' ? 'row' : 'column'})`})`);
          } else {
            sheetFormulas++;
            const si = fa.t === 'shared' && fa.si !== undefined ? fa.si : undefined;
            if (si !== undefined && !body) {
              // A copy of a shared formula joins the group of the cell that holds the formula's text.
              const g = groups.get(sharedKey.get(si) ?? '');
              if (g) widen(g, r, col);
              else pending.set(si, [...(pending.get(si) ?? []), [r, col]]);
            } else if (body) {
              const shown = fa.t === 'array' ? `{=${body}}` : `=${body}`;
              const k = `${fa.t === 'array' ? 'array:' : ''}${pattern(body, r, col)}`;
              const g = groups.get(k) ?? { formula: shown, count: 0, top: r, bottom: r, left: col, right: col };
              widen(g, r, col);
              groups.set(k, g);
              if (si !== undefined) {
                sharedKey.set(si, k);
                for (const [pr, pc] of pending.get(si) ?? []) widen(g, pr, pc);
                pending.delete(si);
              }
            }
            for (const m of body.matchAll(/\[(\d+)\]/g)) {
              const link = links.find((l) => l.index === Number(m[1]));
              if (link) { link.uses++; link.example ??= `${sheet.name}!${ref}`; }
            }
          }
        }
        const v = c.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        let value = '';
        if (a.t === 's' && v !== undefined) value = shared[Number(v)] ?? '';
        else if (a.t === 'inlineStr') value = textOf(c.match(/<is>([\s\S]*?)<\/is>/)?.[1] ?? '');
        else if (a.t === 'b' && v !== undefined) value = v === '1' ? 'TRUE' : 'FALSE';
        else if (a.t === 'e' && v !== undefined) { value = decode(v); if (errors.length < 12) errors.push(`${value} at ${sheet.name}!${ref}`); else errors.push(''); }
        else if (v !== undefined) value = a.s !== undefined && dates.has(Number(a.s)) && a.t !== 'str' ? serialDate(Number(v), date1904) : decode(v);
        if (value !== '') values++;
        while (cells.length < col) cells.push('');
        cells[col] = clean(value);
      }
      if (cells.some((x) => x.trim())) {
        rowCount++;
        if (rows.length < limits.rowsPerSheet) rows.push(cells.join('\t'));
      }
    }
    formulas += sheetFormulas;
    const hiddenCols = elements(xml.match(/<cols\b[\s\S]*?<\/cols>/)?.[0] ?? '', 'col').filter((e) => /\bhidden="(1|true)"/.test(e))
      .reduce((n, e) => { const a = attrs(e); return n + Math.max(1, Number(a.max ?? 0) - Number(a.min ?? 0) + 1); }, 0);
    const merged = elements(xml, 'mergeCell').length;
    const formats = elements(xml, 'conditionalFormatting').length;
    const protectedSheet = /<sheetProtection\b/.test(xml);

    // Validation lists: what may be typed in a cell, often the list behind a drop-down.
    for (const dv of [...elements(xml, 'dataValidation'), ...elements(xml, 'x14:dataValidation')]) {
      const a = attrs(openTag(dv));
      const sqref = a.sqref ?? dv.match(/<xm:sqref>([\s\S]*?)<\/xm:sqref>/)?.[1] ?? '';
      const f1 = decode(dv.match(/<(?:x14:)?formula1>(?:<xm:f>)?([\s\S]*?)(?:<\/xm:f>)?<\/(?:x14:)?formula1>/)?.[1] ?? '');
      if (validations.length < 40) validations.push(`${sheet.name}!${sqref}: ${a.type ?? 'any'}${f1 ? ` ${f1.startsWith('"') ? f1 : `=${f1}`}` : ''}`);
    }
    // Tables, comments and pivot tables hang off the sheet's own relationships.
    for (const rel of own.values()) {
      if (rel.type === 'table') {
        const t = await read(rel.target);
        const ta = attrs(openTag(elements(t, 'table')[0] ?? ''));
        const cols = elements(t, 'tableColumn').map((e) => attrs(openTag(e)).name ?? '').filter(Boolean);
        tables.push(`${ta.displayName ?? ta.name ?? 'table'} on ${sheet.name}!${ta.ref ?? ''}${cols.length ? ` (columns: ${cols.slice(0, 24).join(', ')}${cols.length > 24 ? `, and ${cols.length - 24} more` : ''})` : ''}`);
      } else if (rel.type === 'comments' || rel.type === 'threadedComment') {
        const t = await read(rel.target);
        for (const cm of [...elements(t, 'comment'), ...elements(t, 'threadedComment')]) {
          notes++;
          if (noteSamples.length < 15) noteSamples.push(`${sheet.name}!${attrs(openTag(cm)).ref ?? ''}: "${clean(textOf(cm) || decode(cm.match(/<text>([\s\S]*?)<\/text>/)?.[1] ?? '').replace(/<[^>]+>/g, ''))}"`);
        }
      } else if (rel.type === 'pivotTable') {
        const t = await read(rel.target);
        const pa = attrs(openTag(elements(t, 'pivotTableDefinition')[0] ?? ''));
        const loc = attrs(openTag(elements(t, 'location')[0] ?? '')).ref ?? '';
        pivots.push(`${pa.name ?? 'pivot table'} at ${sheet.name}!${loc}${caches.get(pa.cacheId ?? '') ? ` (from ${caches.get(pa.cacheId ?? '')})` : ''}`);
      }
    }

    const all = [...groups.values()];
    const ordered = [...all].sort((a, b) => b.count - a.count).slice(0, MAX_FORMULA_GROUPS)
      .sort((a, b) => a.top - b.top || a.left - b.left);
    if (ordered.length) {
      formulaText.push(`${sheet.name} (${label}): ${sheetFormulas} formula cells, ${all.length} distinct formulas`);
      for (const g of ordered) formulaText.push(`- ${where(g)}: ${g.formula.length > MAX_FORMULA_CHARS ? `${g.formula.slice(0, MAX_FORMULA_CHARS)} [the formula continues: ${g.formula.length} characters]` : g.formula}`);
      if (all.length > ordered.length) formulaText.push(`- ${all.length - ordered.length} further distinct formulas on this sheet, each filling fewer cells, are not listed.`);
    }
    const facts = [
      label, dimension && `used range ${dimension}`, `${values} values`, sheetFormulas && `${sheetFormulas} formulas`,
      hiddenRows && `${hiddenRows} hidden rows`, hiddenCols && `${hiddenCols} hidden columns`, merged && `${merged} merged ranges`,
      formats && `${formats} conditional formats`, protectedSheet && 'protected',
    ].filter(Boolean).join(' · ');
    lines.push(`- ${sheet.name}: ${facts}`);
    valueSheets.push({ name: sheet.name, label, rows, total: rowCount });
  }

  const connectionsXml = await read('xl/connections.xml');
  const connections = elements(connectionsXml, 'connection').map((e) => {
    const a = attrs(openTag(e));
    const db = attrs(openTag(elements(e, 'dbPr')[0] ?? ''));
    return `${a.name ?? 'connection'}${/Microsoft\.Mashup/i.test(db.connection ?? '') ? ' (Power Query)' : ''}${a.description ? ` — ${a.description}` : ''}`;
  });
  const queryTables = Object.keys(zip.files).filter((n) => /^xl\/queryTables\/queryTable\d+\.xml$/.test(n)).length;
  const macros = Boolean(zip.file('xl/vbaProject.bin'));
  const charts = Object.keys(zip.files).filter((n) => /^xl\/charts\/chart\d+\.xml$/.test(n)).length;
  const hidden = sheets.filter((s) => s.state === 'hidden').length, veryHidden = sheets.filter((s) => s.state === 'veryHidden').length;

  const head = [
    '--- Workbook structure ---',
    `Sheets: ${sheets.length}${hidden ? `, ${hidden} hidden` : ''}${veryHidden ? `, ${veryHidden} very hidden (visible only from the VBA editor or code)` : ''}; ${formulas} formula cells in all.`,
    ...lines,
    names.length ? `Defined names (${names.length}): ${names.slice(0, MAX_NAMES).map((n) => `${n.name}${n.scope ? ` [${n.scope}]` : ''}${n.hidden ? ' (hidden)' : ''} = ${n.value}`).join('; ')}${names.length > MAX_NAMES ? `; and ${names.length - MAX_NAMES} more` : ''}.` : '',
    tables.length ? `Tables: ${tables.join('; ')}.` : '',
    validations.length ? `Validation (what each range accepts): ${validations.join('; ')}.` : '',
    links.length ? `Links to other workbooks (the values from them are as last saved, not refreshed): ${links.map((l) => `[${l.index}] ${l.target}${l.sheets.length ? ` (sheets ${l.sheets.join(', ')})` : ''}, used by ${l.uses} formula${l.uses === 1 ? '' : 's'}${l.example ? `, e.g. ${l.example}` : ''}`).join('; ')}.` : '',
    dataTables.length ? `What-if data tables: ${dataTables.join('; ')}.` : '',
    pivots.length ? `Pivot tables: ${pivots.join('; ')}.` : '',
    connections.length || queryTables ? `Queries and connections: ${[...connections, queryTables ? `${queryTables} query tables` : ''].filter(Boolean).join('; ')}.` : '',
    macros ? 'Macros: the workbook carries a VBA project (it was not run).' : '',
    charts ? `Charts: ${charts}.` : '',
    errors.length ? `Error values in the saved results: ${errors.length} cells, e.g. ${errors.filter(Boolean).join('; ')}.` : '',
    notes ? `Notes and comments: ${notes}, e.g. ${noteSamples.join('; ')}.` : '',
    'Values below are as last saved by Excel (formula cells show their last calculated value); cells formatted as dates are written YYYY-MM-DD.',
  ].filter(Boolean);
  const structure = [head.join('\n'), formulaText.length ? `--- Formulas by sheet (each distinct formula once, with the cells it fills) ---\n${formulaText.join('\n')}` : ''].filter(Boolean).join('\n\n');
  // Values share what room is left fairly: small sheets (often the summary or the inputs) stay whole, big data sheets give way.
  const shown = fairShare(valueSheets.map((s) => s.rows), (limits.chars ?? Infinity) - structure.length - valueSheets.length * 120);
  const valueText = valueSheets.map((s, i) => {
    if (shown[i] < s.total) partial = true;
    const count = shown[i] < s.total ? `the first ${shown[i]} of ${s.total} rows` : `${s.total} rows`;
    return `--- Sheet: ${s.name} (${s.label}; ${count}) ---\n${s.rows.slice(0, shown[i]).join('\n')}`;
  });
  return { text: [structure, ...valueText].join('\n\n'), partial };
}

/** How many rows of each sheet fit in the budget, sharing it out from the smallest sheet up so each gets a fair part. */
function fairShare(sheets: string[][], budget: number): number[] {
  const sizes = sheets.map((rows) => rows.reduce((n, r) => n + r.length + 1, 0));
  const allowed = sizes.map(() => 0);
  let remaining = Math.max(0, budget), left = sheets.length;
  for (const i of sizes.map((_, i) => i).sort((a, b) => sizes[a] - sizes[b])) {
    allowed[i] = Math.min(sizes[i], Math.floor(remaining / left));
    remaining -= allowed[i];
    left--;
  }
  return sheets.map((rows, i) => {
    let n = 0, used = 0;
    while (n < rows.length && used + rows[n].length + 1 <= allowed[i]) used += rows[n++].length + 1;
    return n;
  });
}
