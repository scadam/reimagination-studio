// @vitest-environment jsdom
import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeDocx, type DocxInput } from './docx';
import { makeXlsx, type XlsxInput } from './xlsx';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
const SML = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

const read = (zip: JSZip, name: string) => zip.file(name)!.async('string');
const names = (zip: JSZip) => Object.keys(zip.files).sort();
const all = (node: Document | Element, ns: string, tag: string) => [...node.getElementsByTagNameNS(ns, tag)];
const w = (el: Element | undefined, name: string) => el?.getAttributeNS(W, name) ?? null;
const textOf = (el: Element) => all(el, W, 't').map((t) => t.textContent).join('');
const runsOf = (p: Element) => all(p, W, 'r').map((r) => [textOf(r), all(r, W, 'b').length > 0]);

/** A part parsed with the DOM's strict XML parser; the test fails if it is not well-formed. */
async function xml(zip: JSZip, name: string): Promise<Document> {
  const doc = new DOMParser().parseFromString(await read(zip, name), 'application/xml');
  expect(doc.documentElement.localName, `${name}: ${doc.documentElement.textContent}`).not.toBe('parsererror');
  return doc;
}

/** The content type of each part but [Content_Types].xml itself, from its override or else the default for its extension. */
async function contentTypes(zip: JSZip): Promise<Record<string, string>> {
  const types = await xml(zip, '[Content_Types].xml');
  const defaults = new Map([...types.getElementsByTagName('Default')].map((d) => [d.getAttribute('Extension'), d.getAttribute('ContentType')!]));
  const overrides = new Map([...types.getElementsByTagName('Override')].map((o) => [o.getAttribute('PartName'), o.getAttribute('ContentType')!]));
  return Object.fromEntries(names(zip).filter((n) => n !== '[Content_Types].xml').map((n) => [n, overrides.get(`/${n}`) ?? defaults.get(n.split('.').pop()!) ?? '']));
}

/**
 * What would make Word or Excel repair a package: a folder entry, a part with no content type, a content type or a relationship for a
 * part that is not there, a reference with no relationship, a part that is not well-formed XML.
 */
async function problems(bytes: Buffer): Promise<string[]> {
  const zip = await JSZip.loadAsync(bytes);
  const found: string[] = [];
  for (const part of [...(await xml(zip, '[Content_Types].xml')).getElementsByTagName('Override')]) {
    if (!zip.file(part.getAttribute('PartName')!.slice(1))) found.push(`a content type for ${part.getAttribute('PartName')}, which is not there`);
  }
  for (const [name, type] of Object.entries(await contentTypes(zip))) {
    if (name.endsWith('/')) found.push(`a folder entry, ${name}`);
    else if (!type) found.push(`no content type for ${name}`);
    else await xml(zip, name);
  }
  for (const name of names(zip).filter((n) => n.endsWith('.rels'))) {
    const folder = name.replace(/_rels\/[^/]*$/, '');
    const ids = new Set<string>();
    for (const rel of [...(await xml(zip, name)).getElementsByTagName('Relationship')]) {
      if (ids.has(rel.getAttribute('Id')!)) found.push(`${name}: ${rel.getAttribute('Id')} twice`);
      ids.add(rel.getAttribute('Id')!);
      if (!zip.file(`${folder}${rel.getAttribute('Target')}`)) found.push(`${name}: ${rel.getAttribute('Id')} points at ${folder}${rel.getAttribute('Target')}, which is not there`);
    }
    const owner = `${folder}${name.split('/').pop()!.replace(/\.rels$/, '')}`;
    if (zip.file(owner)) for (const m of (await read(zip, owner)).matchAll(/\sr:id="([^"]*)"/g)) if (!ids.has(m[1])) found.push(`${owner}: ${m[1]} has no relationship`);
  }
  return found;
}

afterEach(() => {
  vi.useRealTimers();
});

const report: DocxInput = {
  title: 'Fabrikam & Sons <Review>',
  subtitle: 'Q3 "board" pack',
  author: 'Ana Ruiz',
  footer: 'Fabrikam \u2014 internal',
  blocks: [
    { kind: 'heading', text: 'Summary' },
    { kind: 'paragraph', text: 'Sales rose **12%** in the quarter, led by **Kyoto** \u2014 \u4eac\u90fd\u306e\u58f2\u4e0a \ud83c\udf89.' },
    { kind: 'paragraph', text: '   ' },
    { kind: 'bullets', items: ['First **point**', '', 'Second point'] },
    { kind: 'bullets', items: [] },
    { kind: 'heading', text: 'Detail', level: 2 },
    { kind: 'table', columns: ['Region', 'Revenue', 'Note'], rows: [['North', '1,200', 'Up'], ['South'], ['East', '900', 'Flat', 'dropped']] },
    { kind: 'table', columns: [], rows: [['no heading, so no table']] },
    { kind: 'heading', text: 'Next steps', level: 3 },
  ],
};

describe('makeDocx', () => {
  it('is a package Word opens: every part there, typed, well-formed and related', async () => {
    const bytes = await makeDocx(report);
    const zip = await JSZip.loadAsync(bytes);
    expect(names(zip)).toEqual([
      '[Content_Types].xml', '_rels/.rels', 'docProps/app.xml', 'docProps/core.xml', 'word/_rels/document.xml.rels', 'word/document.xml',
      'word/footer1.xml', 'word/numbering.xml', 'word/settings.xml', 'word/styles.xml',
    ]);
    expect(await contentTypes(zip)).toEqual({
      '_rels/.rels': 'application/vnd.openxmlformats-package.relationships+xml',
      'docProps/app.xml': 'application/vnd.openxmlformats-officedocument.extended-properties+xml',
      'docProps/core.xml': 'application/vnd.openxmlformats-package.core-properties+xml',
      'word/_rels/document.xml.rels': 'application/vnd.openxmlformats-package.relationships+xml',
      'word/document.xml': `${WML}.document.main+xml`,
      'word/footer1.xml': `${WML}.footer+xml`,
      'word/numbering.xml': `${WML}.numbering+xml`,
      'word/settings.xml': `${WML}.settings+xml`,
      'word/styles.xml': `${WML}.styles+xml`,
    });
    const rels = [...(await xml(zip, 'word/_rels/document.xml.rels')).getElementsByTagName('Relationship')];
    expect(Object.fromEntries(rels.map((r) => [r.getAttribute('Type')!.split('/').pop(), r.getAttribute('Target')]))).toEqual({
      styles: 'styles.xml', settings: 'settings.xml', numbering: 'numbering.xml', footer: 'footer1.xml',
    });
    const reference = all(await xml(zip, 'word/document.xml'), W, 'footerReference')[0];
    expect(rels.find((r) => r.getAttribute('Id') === reference.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'))?.getAttribute('Target')).toBe('footer1.xml');
    expect(textOf((await xml(zip, 'word/footer1.xml')).documentElement)).toBe('Fabrikam \u2014 internal');
    expect(await problems(bytes)).toEqual([]);
  });

  it('has no footer part when there is no footer', async () => {
    const bytes = await makeDocx({ ...report, footer: '  ' });
    const zip = await JSZip.loadAsync(bytes);
    expect(names(zip)).not.toContain('word/footer1.xml');
    expect(await read(zip, '[Content_Types].xml')).not.toContain('footer');
    expect(await read(zip, 'word/_rels/document.xml.rels')).not.toContain('footer');
    expect(all(await xml(zip, 'word/document.xml'), W, 'footerReference')).toHaveLength(0);
    expect(await problems(bytes)).toEqual([]);
  });

  it('writes text as it was given: escaped, spaces kept, emoji and Japanese kept, characters XML cannot hold left out', async () => {
    const zip = await JSZip.loadAsync(await makeDocx({
      title: 'Fabrikam & Sons <Review>',
      blocks: [
        { kind: 'paragraph', text: 'It\'s "quoted" & <tagged> \ud83c\udf89 \u4eac\u90fd\u306e\u58f2\u4e0a\u0001\u000B\uFFFE\uD800 ok' },
        { kind: 'paragraph', text: '  Indented\tand\r\nbroken  ' },
      ],
    }));
    const raw = await read(zip, 'word/document.xml');
    expect(raw).toContain('Fabrikam &amp; Sons &lt;Review&gt;');
    expect(raw).toContain('It&apos;s &quot;quoted&quot; &amp; &lt;tagged&gt; \ud83c\udf89 \u4eac\u90fd\u306e\u58f2\u4e0a ok');
    expect(raw).toContain('<w:t xml:space="preserve">  Indented</w:t><w:tab/><w:t xml:space="preserve">and</w:t><w:br/><w:t xml:space="preserve">broken  </w:t>');
    expect(all(await xml(zip, 'word/document.xml'), W, 'p').map(textOf)).toEqual([
      'Fabrikam & Sons <Review>', 'It\'s "quoted" & <tagged> \ud83c\udf89 \u4eac\u90fd\u306e\u58f2\u4e0a ok', '  Indentedandbroken  ',
    ]);
    expect(await read(zip, 'docProps/core.xml')).toContain('<dc:title>Fabrikam &amp; Sons &lt;Review&gt;</dc:title>');
  });

  it('makes **bold** spans bold runs and leaves a ** with no partner as it is', async () => {
    const zip = await JSZip.loadAsync(await makeDocx({
      title: 'T',
      blocks: [{ kind: 'paragraph', text: 'Sales rose **12%**, led by **Kyoto**.' }, { kind: 'bullets', items: ['**Owner:** Ana', '2 ** 3 is 8'] }],
    }));
    const [, paragraph, owner, sum] = all(await xml(zip, 'word/document.xml'), W, 'p');
    expect(runsOf(paragraph)).toEqual([['Sales rose ', false], ['12%', true], [', led by ', false], ['Kyoto', true], ['.', false]]);
    expect(runsOf(owner)).toEqual([['Owner:', true], [' Ana', false]]);
    expect(runsOf(sum)).toEqual([['2 ** 3 is 8', false]]);
  });

  it('makes bullets list items that point at a bullet list in numbering.xml', async () => {
    const zip = await JSZip.loadAsync(await makeDocx(report));
    const items = all(await xml(zip, 'word/document.xml'), W, 'p').filter((p) => all(p, W, 'numPr').length);
    expect(items.map(textOf)).toEqual(['First point', 'Second point']);
    for (const p of items) expect([w(all(p, W, 'pStyle')[0], 'val'), w(all(p, W, 'ilvl')[0], 'val'), w(all(p, W, 'numId')[0], 'val')]).toEqual(['ListParagraph', '0', '1']);
    const numbering = await xml(zip, 'word/numbering.xml');
    const num = all(numbering, W, 'num').find((n) => w(n, 'numId') === '1')!;
    const list = all(numbering, W, 'abstractNum').find((a) => w(a, 'abstractNumId') === w(all(num, W, 'abstractNumId')[0], 'val'))!;
    const level = all(list, W, 'lvl').find((l) => w(l, 'ilvl') === '0')!;
    expect([w(all(level, W, 'numFmt')[0], 'val'), w(all(level, W, 'lvlText')[0], 'val')]).toEqual(['bullet', '\u2022']);
    expect(all(await xml(zip, 'word/styles.xml'), W, 'style').some((s) => w(s, 'styleId') === 'ListParagraph')).toBe(true);
  });

  it('writes a table across the page with a header row that repeats, each row made as long as the header', async () => {
    const zip = await JSZip.loadAsync(await makeDocx(report));
    const tables = all(await xml(zip, 'word/document.xml'), W, 'tbl');
    expect(tables).toHaveLength(1);
    const [table] = tables;
    expect([w(all(table, W, 'tblW')[0], 'w'), w(all(table, W, 'tblW')[0], 'type')]).toEqual(['5000', 'pct']);
    const rows = all(table, W, 'tr');
    expect(rows.map((r) => all(r, W, 'tblHeader').length)).toEqual([1, 0, 0, 0]);
    expect(rows.map((r) => all(r, W, 'tc').map(textOf))).toEqual([['Region', 'Revenue', 'Note'], ['North', '1,200', 'Up'], ['South', '', ''], ['East', '900', 'Flat']]);
    expect(rows.flatMap((r) => all(r, W, 'tc')).every((cell) => all(cell, W, 'p').length === 1)).toBe(true);
    expect(all(rows[0], W, 'r').every((r) => all(r, W, 'b').length === 1)).toBe(true);
    // The grid fills the width between the margins of an A4 page.
    expect(all(table, W, 'gridCol').reduce((sum, col) => sum + Number(w(col, 'w')), 0)).toBe(11906 - 2 * 1440);
    const style = all(await xml(zip, 'word/styles.xml'), W, 'style').find((s) => w(s, 'styleId') === w(all(table, W, 'tblStyle')[0], 'val'))!;
    const header = all(style, W, 'tblStylePr').find((s) => w(s, 'type') === 'firstRow')!;
    expect([all(header, W, 'b').length, w(all(header, W, 'shd')[0], 'fill')]).toEqual([1, 'DCE6F2']);
    expect([...all(style, W, 'tblBorders')[0].children].map((b) => [b.localName, w(b, 'val'), w(b, 'sz')])).toEqual(
      ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((side) => [side, 'single', '4']),
    );
  });

  it('puts the title first and the subtitle next, in their styles, and leaves out blocks with nothing in them', async () => {
    const zip = await JSZip.loadAsync(await makeDocx(report));
    const body = all(await xml(zip, 'word/document.xml'), W, 'body')[0];
    expect([...body.children].map((el) => (el.localName === 'p' ? w(all(el, W, 'pStyle')[0], 'val') ?? 'Normal' : el.localName))).toEqual([
      'Title', 'Subtitle', 'Heading1', 'Normal', 'ListParagraph', 'ListParagraph', 'Heading2', 'tbl', 'Normal', 'Heading3', 'sectPr',
    ]);
    expect([textOf(body.children[0]), textOf(body.children[1])]).toEqual(['Fabrikam & Sons <Review>', 'Q3 "board" pack']);
    const empty = await makeDocx({ title: ' ', blocks: [{ kind: 'paragraph', text: '' }, { kind: 'table', columns: ['', ''], rows: [] }] });
    expect([...all(await xml(await JSZip.loadAsync(empty), 'word/document.xml'), W, 'body')[0].children].map((el) => el.localName)).toEqual(['p', 'sectPr']);
    expect(await problems(empty)).toEqual([]);
  });

  it('sets Aptos 11 pt, a 26 pt title and the language, with the East Asian language for Japanese, Korean and Chinese', async () => {
    const defaults = async (input: DocxInput) => {
      const styles = await xml(await JSZip.loadAsync(await makeDocx(input)), 'word/styles.xml');
      const rPr = all(styles, W, 'rPrDefault')[0];
      const title = all(styles, W, 'style').find((s) => w(s, 'styleId') === 'Title')!;
      const lang = all(rPr, W, 'lang')[0];
      return { fonts: all(rPr, W, 'rFonts')[0], size: w(all(rPr, W, 'sz')[0], 'val'), title: w(all(title, W, 'sz')[0], 'val'), lang: [w(lang, 'val'), w(lang, 'eastAsia')] };
    };
    const british = await defaults(report);
    expect([w(british.fonts, 'ascii'), w(british.fonts, 'hAnsi'), british.fonts.hasAttributeNS(W, 'eastAsia')]).toEqual(['Aptos', 'Aptos', false]);
    expect([british.size, british.title, british.lang]).toEqual(['22', '52', ['en-GB', null]]);
    expect((await defaults({ ...report, language: 'ja-JP' })).lang).toEqual(['ja-JP', 'ja-JP']);
    expect((await defaults({ ...report, language: 'ko-KR' })).lang).toEqual(['ko-KR', 'ko-KR']);
    expect((await defaults({ ...report, language: 'zh-CN' })).lang).toEqual(['zh-CN', 'zh-CN']);
    expect((await defaults({ ...report, language: 'fr-FR' })).lang).toEqual(['fr-FR', null]);
    expect((await defaults({ ...report, language: '"><x' })).lang).toEqual(['en-GB', null]);
  });

  it('runs Hebrew and Arabic documents right to left, and no other language', async () => {
    const parts = async (language: string) => {
      const bytes = await makeDocx({ ...report, language });
      const zip = await JSZip.loadAsync(bytes);
      const [document, styles] = await Promise.all([xml(zip, 'word/document.xml'), xml(zip, 'word/styles.xml')]);
      const normal = all(styles, W, 'style').find((s) => w(s, 'styleId') === 'Normal')!;
      const rPr = all(styles, W, 'rPrDefault')[0];
      return {
        bytes,
        normal: all(normal, W, 'bidi').length,
        table: all(all(document, W, 'tblPr')[0], W, 'bidiVisual').length,
        page: all(all(document, W, 'sectPr')[0], W, 'bidi').length,
        lang: w(all(rPr, W, 'lang')[0], 'bidi'),
        cs: w(all(rPr, W, 'rFonts')[0], 'cs'),
      };
    };
    for (const language of ['ar-AE', 'he-IL']) {
      const rtl = await parts(language);
      expect(await problems(rtl.bytes)).toEqual([]);
      expect([rtl.normal, rtl.table, rtl.page, rtl.lang, rtl.cs]).toEqual([1, 1, 1, language, 'Arial']);
    }
    for (const language of ['en-GB', 'fr-FR', 'nl-NL', 'ja-JP']) {
      const ltr = await parts(language);
      expect([ltr.normal, ltr.table, ltr.page, ltr.lang, ltr.cs]).toEqual([0, 0, 0, null, null]);
      expect(await read(await JSZip.loadAsync(ltr.bytes), 'word/document.xml')).not.toContain('bidi');
    }
  });

  it('records the title, the author and a fixed date in the core properties', async () => {
    const core = await read(await JSZip.loadAsync(await makeDocx(report)), 'docProps/core.xml');
    expect(core).toContain('<dc:creator>Ana Ruiz</dc:creator>');
    expect(core).toContain('<dcterms:created xsi:type="dcterms:W3CDTF">2026-01-01T00:00:00Z</dcterms:created>');
    expect(core).toContain('<dcterms:modified xsi:type="dcterms:W3CDTF">2026-01-01T00:00:00Z</dcterms:modified>');
    expect(await read(await JSZip.loadAsync(await makeDocx({ title: 'T', blocks: [] })), 'docProps/core.xml')).toContain('<dc:creator>Reimagination Studio</dc:creator>');
  });

  it('gives the same bytes for the same input, whenever it is made', async () => {
    vi.setSystemTime(new Date('2030-05-06T07:08:09Z'));
    const first = await makeDocx(report);
    vi.setSystemTime(new Date('2031-11-12T13:14:15Z'));
    const second = await makeDocx(JSON.parse(JSON.stringify(report)) as DocxInput);
    expect(first.equals(second)).toBe(true);
    expect(Object.values((await JSZip.loadAsync(first)).files).map((f) => f.date.toISOString())).toEqual(Array(10).fill('2026-01-01T00:00:00.000Z'));
  });
});

const book: XlsxInput = {
  title: 'Pipeline & "forecast"',
  author: 'Ana Ruiz',
  sheets: [
    {
      name: 'Deals',
      columns: ['Account', 'Amount', 'Code', 'Note'],
      rows: [
        ['Fabrikam & Sons', 1200.5, '007', 'Kyoto \u4eac\u90fd \ud83c\udf89'],
        ['<Contoso>', -3, '1e3', null],
        [null, 0, '', 'Line one\nLine two'],
      ],
    },
    { name: 'Notes', columns: ['Text'], rows: [['It\'s "quoted"']], widths: [42] },
  ],
};

/** The cells of a sheet by reference: their type, their format and what they hold. */
async function cells(zip: JSZip, n: number): Promise<Record<string, { t: string | null; s: string | null; v: string | null }>> {
  const sheet = await xml(zip, `xl/worksheets/sheet${n}.xml`);
  return Object.fromEntries(all(sheet, S, 'c').map((c) => [c.getAttribute('r')!, { t: c.getAttribute('t'), s: c.getAttribute('s'), v: c.textContent }]));
}

describe('makeXlsx', () => {
  it('is a package Excel opens: every part there, typed, well-formed and related, with no shared strings', async () => {
    const bytes = await makeXlsx(book);
    const zip = await JSZip.loadAsync(bytes);
    expect(names(zip)).toEqual([
      '[Content_Types].xml', '_rels/.rels', 'docProps/app.xml', 'docProps/core.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml',
      'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml',
    ]);
    expect(await contentTypes(zip)).toEqual({
      '_rels/.rels': 'application/vnd.openxmlformats-package.relationships+xml',
      'docProps/app.xml': 'application/vnd.openxmlformats-officedocument.extended-properties+xml',
      'docProps/core.xml': 'application/vnd.openxmlformats-package.core-properties+xml',
      'xl/_rels/workbook.xml.rels': 'application/vnd.openxmlformats-package.relationships+xml',
      'xl/styles.xml': `${SML}.styles+xml`,
      'xl/workbook.xml': `${SML}.sheet.main+xml`,
      'xl/worksheets/sheet1.xml': `${SML}.worksheet+xml`,
      'xl/worksheets/sheet2.xml': `${SML}.worksheet+xml`,
    });
    const workbook = await xml(zip, 'xl/workbook.xml');
    const rels = [...(await xml(zip, 'xl/_rels/workbook.xml.rels')).getElementsByTagName('Relationship')];
    const target = (id: string | null) => rels.find((r) => r.getAttribute('Id') === id)?.getAttribute('Target');
    expect(all(workbook, S, 'sheet').map((s) => [s.getAttribute('name'), s.getAttribute('sheetId'), target(s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'))])).toEqual([
      ['Deals', '1', 'worksheets/sheet1.xml'], ['Notes', '2', 'worksheets/sheet2.xml'],
    ]);
    expect(rels.map((r) => r.getAttribute('Type')!.split('/').pop())).toEqual(['worksheet', 'worksheet', 'styles']);
    expect(await problems(bytes)).toEqual([]);
  });

  it('writes finite numbers as numbers and everything else as text in the cell, numeric-looking text included', async () => {
    const zip = await JSZip.loadAsync(await makeXlsx(book));
    const deals = await cells(zip, 1);
    expect([deals.B2, deals.B3, deals.B4]).toEqual([{ t: null, s: '2', v: '1200.5' }, { t: null, s: '2', v: '-3' }, { t: null, s: '2', v: '0' }]);
    expect([deals.C2, deals.C3]).toEqual([{ t: 'inlineStr', s: '2', v: '007' }, { t: 'inlineStr', s: '2', v: '1e3' }]);
    expect([deals.A4, deals.C4, deals.D3]).toEqual([undefined, undefined, undefined]);
    const raw = await read(zip, 'xl/worksheets/sheet1.xml');
    expect(raw).toContain('<c r="B2" s="2"><v>1200.5</v></c>');
    expect(raw).toContain('<c r="C2" s="2" t="inlineStr"><is><t xml:space="preserve">007</t></is></c>');
    const odd = await cells(await JSZip.loadAsync(await makeXlsx({ sheets: [{ name: 'Odd', columns: ['A', 'B', 'C'], rows: [[Number.NaN, Infinity, 1e21]] }] })), 1);
    expect([odd.A2, odd.B2, odd.C2]).toEqual([{ t: 'inlineStr', s: '2', v: 'NaN' }, { t: 'inlineStr', s: '2', v: 'Infinity' }, { t: null, s: '2', v: '1e+21' }]);
  });

  it('writes text as it was given: escaped, emoji, Japanese and line breaks kept, characters XML cannot hold left out', async () => {
    const zip = await JSZip.loadAsync(await makeXlsx(book));
    const deals = await cells(zip, 1);
    expect([deals.A2.v, deals.A3.v, deals.D2.v, deals.D4.v]).toEqual(['Fabrikam & Sons', '<Contoso>', 'Kyoto \u4eac\u90fd \ud83c\udf89', 'Line one\nLine two']);
    expect(await read(zip, 'xl/worksheets/sheet1.xml')).toContain('Fabrikam &amp; Sons</t>');
    expect(await read(zip, 'xl/worksheets/sheet1.xml')).toContain('&lt;Contoso&gt;</t>');
    expect(await read(zip, 'xl/worksheets/sheet2.xml')).toContain('It&apos;s &quot;quoted&quot;</t>');
    expect(await read(zip, 'docProps/core.xml')).toContain('<dc:title>Pipeline &amp; &quot;forecast&quot;</dc:title>');
    const odd = await JSZip.loadAsync(await makeXlsx({ sheets: [{ name: 'Odd', columns: ['A'], rows: [['a\u0001b\uFFFF\uDC00c'], ['_x0041_'], ['x'.repeat(40_000)]] }] }));
    const cell = await cells(odd, 1);
    expect(cell.A2.v).toBe('abc');
    // Excel would read _x0041_ as "A", so its underscore is escaped to keep it as it was written.
    expect(await read(odd, 'xl/worksheets/sheet1.xml')).toContain('<t xml:space="preserve">_x005F_x0041_</t>');
    expect(cell.A4.v).toHaveLength(32_767);
  });

  it('makes the header row bold, shaded, ruled and frozen, and wraps the values', async () => {
    const zip = await JSZip.loadAsync(await makeXlsx(book));
    const deals = await cells(zip, 1);
    expect(['A1', 'B1', 'C1', 'D1'].map((ref) => deals[ref])).toEqual(['Account', 'Amount', 'Code', 'Note'].map((v) => ({ t: 'inlineStr', s: '1', v })));
    const sheet = await xml(zip, 'xl/worksheets/sheet1.xml');
    const pane = all(sheet, S, 'pane')[0];
    expect(['ySplit', 'topLeftCell', 'activePane', 'state'].map((a) => pane.getAttribute(a))).toEqual(['1', 'A2', 'bottomLeft', 'frozen']);
    expect(all(sheet, S, 'sheetView')[0].getAttribute('tabSelected')).toBe('1');
    expect(all(await xml(zip, 'xl/worksheets/sheet2.xml'), S, 'sheetView')[0].getAttribute('tabSelected')).toBeNull();
    const styles = await xml(zip, 'xl/styles.xml');
    const items: Record<string, string> = { fonts: 'font', fills: 'fill', borders: 'border', cellStyleXfs: 'xf', cellXfs: 'xf' };
    const list = (tag: string) => all(all(styles, S, tag)[0], S, items[tag]);
    for (const tag of Object.keys(items)) expect(Number(all(styles, S, tag)[0].getAttribute('count')), tag).toBe(list(tag).length);
    const [, heading, value] = list('cellXfs');
    expect(all(list('fonts')[Number(heading.getAttribute('fontId'))], S, 'b')).toHaveLength(1);
    expect(all(list('fills')[Number(heading.getAttribute('fillId'))], S, 'patternFill')[0].getAttribute('patternType')).toBe('solid');
    expect(all(list('borders')[Number(heading.getAttribute('borderId'))], S, 'bottom')[0].getAttribute('style')).toBe('thin');
    expect(all(value, S, 'alignment')[0].getAttribute('wrapText')).toBe('1');
  });

  it('sets column widths as given, or from the content between 8 and 60 characters', async () => {
    const widths = async (zip: JSZip, n: number) => all(await xml(zip, `xl/worksheets/sheet${n}.xml`), S, 'col').map((c) => Number(c.getAttribute('width')));
    const zip = await JSZip.loadAsync(await makeXlsx(book));
    // A Japanese character or an emoji counts as two.
    expect(await widths(zip, 1)).toEqual([17, 8, 8, 15]);
    expect(await widths(zip, 2)).toEqual([42]);
    const wide = await JSZip.loadAsync(await makeXlsx({ sheets: [{ name: 'Wide', columns: ['A', 'B'], rows: [['y'.repeat(100), 'z']] }] }));
    expect(await widths(wide, 1)).toEqual([60, 8]);
  });

  it('runs every sheet right to left in Hebrew and Arabic, and in no other language', async () => {
    const views = async (language?: string) => {
      const zip = await JSZip.loadAsync(await makeXlsx({ ...book, language }));
      return Promise.all([1, 2].map(async (n) => all(await xml(zip, `xl/worksheets/sheet${n}.xml`), S, 'sheetView')[0].getAttribute('rightToLeft')));
    };
    expect(await views('ar-AE')).toEqual(['1', '1']);
    expect(await views('he-IL')).toEqual(['1', '1']);
    for (const language of [undefined, 'en-GB', 'nl-NL', 'ja-JP']) expect(await views(language)).toEqual([null, null]);
    expect((await makeXlsx({ ...book, language: 'en-GB' })).equals(await makeXlsx(book))).toBe(true);
  });

  it('makes sheet names Excel takes: no forbidden characters, 31 characters at most, never empty, no two alike', async () => {
    const sheet = (name: string) => ({ name, columns: [], rows: [] });
    const bytes = await makeXlsx({
      sheets: [
        sheet('Deals'), sheet('deals'), sheet('DEALS'), sheet('a/b\\c?d*e[f]g:h \u2014 a name well over thirty-one characters'), sheet("  'Quoted'  "),
        sheet('[]:*?/\\'), sheet(''), sheet('History'), sheet('x'.repeat(40)), sheet('x'.repeat(40)), sheet('Tab\there'),
      ],
    });
    const names = all(await xml(await JSZip.loadAsync(bytes), 'xl/workbook.xml'), S, 'sheet').map((s) => s.getAttribute('name')!);
    expect(names).toEqual([
      'Deals', 'deals (2)', 'DEALS (3)', 'abcdefgh \u2014 a name well over thi', 'Quoted', 'Sheet6', 'Sheet7', 'History (2)', 'x'.repeat(31), `${'x'.repeat(27)} (2)`, 'Tabhere',
    ]);
    expect(names.every((n) => n.length <= 31)).toBe(true);
    expect(await problems(bytes)).toEqual([]);
  });

  it('writes cell references past Z: AA, AB and on', async () => {
    const columns = Array.from({ length: 50 }, (_, i) => `C${i + 1}`);
    const sheet = await xml(await JSZip.loadAsync(await makeXlsx({ sheets: [{ name: 'Wide', columns, rows: [columns.map((_, i) => i)] }] })), 'xl/worksheets/sheet1.xml');
    const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
    const expected = [...letters, ...letters.slice(0, 24).map((l) => `A${l}`)];
    expect(all(sheet, S, 'c').map((c) => c.getAttribute('r'))).toEqual([...expected.map((l) => `${l}1`), ...expected.map((l) => `${l}2`)]);
    expect(all(sheet, S, 'dimension')[0].getAttribute('ref')).toBe('A1:AX2');
    const far = await xml(await JSZip.loadAsync(await makeXlsx({ sheets: [{ name: 'Far', columns: Array(703).fill('h'), rows: [] }] })), 'xl/worksheets/sheet1.xml');
    expect(all(far, S, 'c').slice(-2).map((c) => c.getAttribute('r'))).toEqual(['ZZ1', 'AAA1']);
    await expect(makeXlsx({ sheets: [{ name: 'Too wide', columns: Array(16_385).fill('h'), rows: [] }] })).rejects.toThrow(/at most/);
  });

  it('has one empty Sheet1 when it is given no sheets', async () => {
    const bytes = await makeXlsx({ sheets: [] });
    const zip = await JSZip.loadAsync(bytes);
    expect(names(zip).filter((n) => n.startsWith('xl/worksheets/'))).toEqual(['xl/worksheets/sheet1.xml']);
    expect(all(await xml(zip, 'xl/workbook.xml'), S, 'sheet').map((s) => s.getAttribute('name'))).toEqual(['Sheet1']);
    const sheet = await xml(zip, 'xl/worksheets/sheet1.xml');
    expect([all(sheet, S, 'row').length, all(sheet, S, 'pane').length, all(sheet, S, 'cols').length]).toEqual([0, 0, 0]);
    expect(await problems(bytes)).toEqual([]);
  });

  it('records the title, the author and a fixed date in the core properties', async () => {
    const core = await read(await JSZip.loadAsync(await makeXlsx(book)), 'docProps/core.xml');
    expect(core).toContain('<dc:creator>Ana Ruiz</dc:creator>');
    expect(core).toContain('<dcterms:created xsi:type="dcterms:W3CDTF">2026-01-01T00:00:00Z</dcterms:created>');
    expect(core).toContain('<dcterms:modified xsi:type="dcterms:W3CDTF">2026-01-01T00:00:00Z</dcterms:modified>');
    const anonymous = await read(await JSZip.loadAsync(await makeXlsx({ sheets: [] })), 'docProps/core.xml');
    expect([anonymous.includes('<dc:creator>Reimagination Studio</dc:creator>'), anonymous.includes('<dc:title>')]).toEqual([true, false]);
  });

  it('gives the same bytes for the same input, whenever it is made', async () => {
    vi.setSystemTime(new Date('2030-05-06T07:08:09Z'));
    const first = await makeXlsx(book);
    vi.setSystemTime(new Date('2031-11-12T13:14:15Z'));
    const second = await makeXlsx(JSON.parse(JSON.stringify(book)) as XlsxInput);
    expect(first.equals(second)).toBe(true);
    expect(Object.values((await JSZip.loadAsync(first)).files).map((f) => f.date.toISOString())).toEqual(Array(9).fill('2026-01-01T00:00:00.000Z'));
  });
});
