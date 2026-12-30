import JSZip from 'jszip';

// A workbook written from nothing: a sheet to a table, its first row the column headings, bold and frozen. Text is written in the cells
// themselves (inline strings), so there is no shared-strings part. For the synthetic documents of a demo: nothing in it is random or
// dated, so the same input gives the same bytes.

/** One sheet: its name, the column headings, the rows (numbers, text or empty cells) and, if wanted, each column's width in characters. */
export type SheetInput = { name: string; columns: string[]; rows: (string | number | null)[][]; widths?: number[] };
/** What a workbook is written from: its sheets, the title and author its properties carry, and its language (sheets run right to left in Hebrew and Arabic). */
export type XlsxInput = { sheets: SheetInput[]; title?: string; author?: string; language?: string };

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const SML = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const STAMP = '2026-01-01T00:00:00Z';
const WIDE = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6\u{1F300}-\u{1FAFF}\u{20000}-\u{3FFFD}]/u;
const ENTITY: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
// Excel's own limits: past them it repairs a workbook or will not open it.
const MAX_ROWS = 1_048_576;
const MAX_COLUMNS = 16_384;
const MAX_TEXT = 32_767;
const MAX_WIDTH = 255;
// The cell formats in styles.xml: 0 the default, 1 a column heading, 2 a value (wrapped, at the top of its cell).
const HEADING = 1;
const VALUE = 2;

/** Text as XML 1.0 can hold it: the control characters it does not allow, U+FFFE, U+FFFF and lone surrogates are dropped. */
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF\u{D800}-\u{DFFF}]/gu, '');
const esc = (s: string) => clean(s).replace(/[&<>"']/g, (c) => ENTITY[c]);
/** Text cut to a length without splitting a surrogate pair. */
const clip = (s: string, max: number) => (s.length <= max ? s : s.slice(0, /[\uD800-\uDBFF]/.test(s[max - 1]) ? max - 1 : max));

/** The letters of a column from its index from 0: A to Z, then AA, AB and so on. */
function column(i: number): string {
  let letters = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return letters;
}

/** About how many characters wide a value shows on its longest line, a wide (CJK, emoji) character counting as two. */
function size(value: unknown): number {
  if (value === null || value === undefined) return 0;
  // The General format shows a number in about 11 characters at most, however many digits it has.
  if (typeof value === 'number' && Number.isFinite(value)) return Math.min(String(value).length, 11);
  let most = 0;
  for (const line of String(value).split(/\r\n?|\n/)) {
    let n = 0;
    for (const ch of line) n += WIDE.test(ch) ? 2 : 1;
    most = Math.max(most, n);
  }
  return most;
}

/** A cell: a finite number as a number, anything else as text in the cell itself (an inline string), and nothing for no value. */
function cell(value: unknown, ref: string, style: number): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
  const text = clip(clean(String(value)).replace(/\r\n?/g, '\n'), MAX_TEXT);
  if (!text) return '';
  // Excel reads _xHHHH_ in text as an escaped character, so where it is meant literally its underscore is escaped.
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(text).replace(/_(?=x[0-9A-Fa-f]{4}_)/g, '_x005F_')}</t></is></c>`;
}

/** A sheet: the column headings in row 1, bold and frozen so they stay in view, then a row for each row given; column A on the right when right to left. */
function worksheet(sheet: SheetInput, selected: boolean, rtl = false): string {
  const head = sheet.columns.length > 0;
  const lines: unknown[][] = head ? [sheet.columns, ...sheet.rows] : sheet.rows;
  const count = lines.reduce((most, line) => Math.max(most, line.length), 0);
  if (lines.length > MAX_ROWS || count > MAX_COLUMNS) throw new Error(`A sheet can have at most ${MAX_ROWS} rows and ${MAX_COLUMNS} columns.`);
  const data = lines.map((line, r) => {
    const cells = line.map((value, c) => cell(value, `${column(c)}${r + 1}`, head && r === 0 ? HEADING : VALUE)).join('');
    return cells && `<row r="${r + 1}">${cells}</row>`;
  }).join('');
  const widths = Array.from({ length: count }, (_, c) => {
    const given = sheet.widths?.[c];
    if (typeof given === 'number' && Number.isFinite(given) && given > 0) return Math.min(given, MAX_WIDTH);
    return Math.min(60, Math.max(8, lines.reduce((most, line) => Math.max(most, size(line[c])), 0) + 2));
  });
  const last = `${column(Math.max(count, 1) - 1)}${Math.max(lines.length, 1)}`;
  const pane = head ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/>' : '';
  return `${DECL}<worksheet xmlns="${MAIN}" xmlns:r="${R}"><dimension ref="${last === 'A1' ? 'A1' : `A1:${last}`}"/>`
    + `<sheetViews><sheetView${selected ? ' tabSelected="1"' : ''}${rtl ? ' rightToLeft="1"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews>`
    + (count ? `<cols>${widths.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '')
    + `<sheetData>${data}</sheetData><pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>`;
}

/**
 * Names Excel takes: none of []:*?/\ or a control character, no apostrophe at either end, at most 31 characters, none empty and no two
 * alike whatever their case. A name already taken has ' (2)', ' (3)' and so on added.
 */
function sheetNames(sheets: SheetInput[]): string[] {
  const trim = (s: string) => s.replace(/^[\s']+|[\s']+$/g, '');
  const taken = new Set(['history']); // Excel keeps the name History for itself.
  return sheets.map((sheet, i) => {
    const base = trim(clip(trim(clean(String(sheet.name ?? '')).replace(/[[\]:*?\/\\\u0000-\u001F\u007F]/g, '')), 31)) || `Sheet${i + 1}`;
    let name = base;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${trim(clip(base, 31 - ` (${n})`.length))} (${n})`;
    taken.add(name.toLowerCase());
    return name;
  });
}

/** Cell formats: the default, a column heading (bold, a light fill, a line below) and a value (wrapped, at the top of its cell). */
const STYLES = `${DECL}<styleSheet xmlns="${MAIN}">`
  + '<fonts count="2"><font><sz val="11"/><name val="Aptos Narrow"/><family val="2"/></font><font><b/><sz val="11"/><name val="Aptos Narrow"/><family val="2"/></font></fonts>'
  + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
  + '<fill><patternFill patternType="solid"><fgColor rgb="FFDDEFFB"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF2464B4"/></bottom><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/>'
  + '<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/></styleSheet>';

const core = (title: string, author: string) => `${DECL}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" `
  + 'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
  + `${clean(title).trim() ? `<dc:title>${esc(title)}</dc:title>` : ''}<dc:creator>${esc(author)}</dc:creator><cp:lastModifiedBy>${esc(author)}</cp:lastModifiedBy>`
  + `<dcterms:created xsi:type="dcterms:W3CDTF">${STAMP}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${STAMP}</dcterms:modified></cp:coreProperties>`;

const APP = `${DECL}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">`
  + '<Application>Reimagination Studio</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop><LinksUpToDate>false</LinksUpToDate><SharedDoc>false</SharedDoc><HyperlinksChanged>false</HyperlinksChanged></Properties>';

const rels = (list: [type: string, target: string][]) => `${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
  + list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${type}" Target="${target}"/>`).join('') + '</Relationships>';

const TYPES: Record<string, string> = {
  'docProps/core.xml': 'application/vnd.openxmlformats-package.core-properties+xml',
  'docProps/app.xml': 'application/vnd.openxmlformats-officedocument.extended-properties+xml',
  'xl/workbook.xml': `${SML}.sheet.main+xml`,
  'xl/styles.xml': `${SML}.styles+xml`,
};
const typeOf = (name: string) => TYPES[name] ?? (name.startsWith('xl/worksheets/') ? `${SML}.worksheet+xml` : undefined);

/** A workbook (.xlsx) with a sheet for each one given, or one empty sheet when none is. */
export async function makeXlsx(input: XlsxInput): Promise<Buffer> {
  const sheets: SheetInput[] = input.sheets?.length ? input.sheets : [{ name: 'Sheet1', columns: [], rows: [] }];
  const names = sheetNames(sheets);
  const author = clean(input.author ?? '').trim() || 'Reimagination Studio';
  const rtl = /^(ar|he)(-|$)/i.test(input.language ?? '');
  const parts: [string, string][] = [
    ['_rels/.rels', rels([[`${R}/officeDocument`, 'xl/workbook.xml'], ['http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], [`${R}/extended-properties`, 'docProps/app.xml']])],
    ['docProps/core.xml', core(input.title ?? '', author)],
    ['docProps/app.xml', APP],
    ['xl/workbook.xml', `${DECL}<workbook xmlns="${MAIN}" xmlns:r="${R}"><bookViews><workbookView activeTab="0"/></bookViews>`
      + `<sheets>${names.map((name, i) => `<sheet name="${esc(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', rels([...sheets.map((_, i): [string, string] => [`${R}/worksheet`, `worksheets/sheet${i + 1}.xml`]), [`${R}/styles`, 'styles.xml']])],
    ['xl/styles.xml', STYLES],
    ...sheets.map((sheet, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, worksheet(sheet, i === 0, rtl)]),
  ];
  parts.unshift(['[Content_Types].xml', `${DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    + parts.filter(([name]) => typeOf(name)).map(([name]) => `<Override PartName="/${name}" ContentType="${typeOf(name)}"/>`).join('') + '</Types>']);
  // Every part dated the same and no folder entries (JSZip would date those now), so the bytes are the same each time.
  const zip = new JSZip();
  for (const [name, xml] of parts) zip.file(name, xml, { date: new Date(STAMP), createFolders: false });
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
