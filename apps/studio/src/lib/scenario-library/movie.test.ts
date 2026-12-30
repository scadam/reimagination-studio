import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { repoPath } from '../env';
import { chromiumPath } from '../production/binaries';
import { buildMovie, MAX_MOVIE_BYTES, moviePlan } from './movie';
import { renderCard } from './movie-cards';
import { niceAxis } from './movie-chart';
import { deckView, readDeck } from './movie-deck';
import { docView, readDocument } from './movie-doc';
import { moviePage } from './movie-page';
import { actionsFrom, fit, ingForm, presentIng, topicOf } from './movie-script';
import { readWorkbook, sheetView } from './movie-sheet';
import { buildTimeline, movieClock, type TimelineInput } from './movie-timeline';
import type { LibraryCatalog, MovieSource } from './types';

/**
 * The movie generator: the pure parts (cards, file views, words and timeline) without a browser, and one whole movie built from a
 * library skill's files in Chromium, which must play from start to end and give a 1280 by 720 poster. The whole movie is built from
 * small stand-in files for the library's approval conditions skill, or, when STUDIO_LIBRARY_CLONE names a clone of the library, from
 * that skill's own files; it is skipped when no Chromium is found.
 */

const NS = {
  x: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main', a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pr: 'http://schemas.openxmlformats.org/package/2006/relationships',
};
const zipOf = async (files: Record<string, string>) => {
  const zip = new JSZip();
  for (const [name, text] of Object.entries(files)) zip.file(name, text);
  return zip.generateAsync({ type: 'nodebuffer' });
};

/** A small workbook: a title merged over two columns on a blue fill, a wide column B, figures, and a second tab. */
const workbook = () => zipOf({
  'xl/workbook.xml': `<workbook xmlns="${NS.x}" xmlns:r="${NS.r}"><sheets><sheet name="Summary" sheetId="1" r:id="rId1"/><sheet name="Items" sheetId="2" r:id="rId2"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${NS.pr}"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>`,
  'xl/styles.xml': `<styleSheet xmlns="${NS.x}"><fonts><font><sz val="11"/></font><font><b/><sz val="20"/><color rgb="FFFFFFFF"/></font></fonts>`
    + '<fills><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F6CBD"/></patternFill></fill></fills>'
    + '<borders><border/></borders><cellXfs><xf fontId="0" fillId="0" borderId="0"/><xf fontId="1" fillId="2" borderId="0"/></cellXfs></styleSheet>',
  'xl/sharedStrings.xml': `<sst xmlns="${NS.x}"><si><t>Compliance assessment pack</t></si><si><t>Conditions evidenced</t></si><si><t>C-09 survey and clearing log disagree</t></si></sst>`,
  'xl/worksheets/sheet1.xml': `<worksheet xmlns="${NS.x}"><cols><col min="2" max="2" width="30" customWidth="1"/></cols><sheetData>`
    + '<row r="2" ht="30" customHeight="1"><c r="B2" s="1" t="s"><v>0</v></c><c r="C2" s="1"/></row><row r="4"><c r="B4" t="s"><v>1</v></c><c r="C4"><v>20</v></c></row>'
    + Array.from({ length: 60 }, (_, i) => `<row r="${i + 6}"><c r="B${i + 6}" t="s"><v>2</v></c><c r="C${i + 6}"><v>${i * 7}</v></c></row>`).join('')
    + '</sheetData><mergeCells><mergeCell ref="B2:C2"/></mergeCells></worksheet>',
  'xl/worksheets/sheet2.xml': `<worksheet xmlns="${NS.x}"><sheetData/></worksheet>`,
});

/** A small Word document: a title in a style, a paragraph and a table, on A4. */
const document = () => zipOf({
  'word/document.xml': `<w:document xmlns:w="${NS.w}"><w:body><w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>Compliance report draft</w:t></w:r></w:p>`
    + '<w:p><w:r><w:t xml:space="preserve">Every condition is mapped to its evidence. </w:t></w:r></w:p>'
    + '<w:tbl><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid><w:tr><w:tc><w:p><w:r><w:t>C-01</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Compliant</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'
    + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>',
  'word/styles.xml': `<w:styles xmlns:w="${NS.w}"><w:style w:type="paragraph" w:styleId="Title"><w:rPr><w:b/><w:sz w:val="56"/><w:color w:val="0F6CBD"/></w:rPr></w:style></w:styles>`,
});

/** A small 16:9 deck of `n` slides, each with a blue bar and a title in a text box. */
const deck = (n: number) => zipOf({
  'ppt/presentation.xml': `<p:presentation xmlns:p="${NS.p}" xmlns:r="${NS.r}"><p:sldIdLst>${Array.from({ length: n }, (_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`,
  'ppt/_rels/presentation.xml.rels': `<Relationships xmlns="${NS.pr}">${Array.from({ length: n }, (_, i) => `<Relationship Id="rId${i + 1}" Target="slides/slide${i + 1}.xml"/>`).join('')}</Relationships>`,
  ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`ppt/slides/slide${i + 1}.xml`, `<p:sld xmlns:p="${NS.p}" xmlns:a="${NS.a}"><p:cSld><p:spTree>`
    + '<p:sp><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="82296"/></a:xfrm><a:prstGeom prst="rect"/><a:solidFill><a:srgbClr val="0F6CBD"/></a:solidFill></p:spPr></p:sp>'
    + '<p:sp><p:nvSpPr><p:cNvSpPr txBox="1"/></p:nvSpPr><p:spPr><a:xfrm><a:off x="548640" y="548640"/><a:ext cx="11094415" cy="777240"/></a:xfrm></p:spPr>'
    + `<p:txBody><a:bodyPr wrap="square"/><a:p><a:r><a:rPr sz="2800" b="1"/><a:t>Slide ${i + 1} &amp; its title</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`])),
});

/** The "What Cowork did" page, in the shape the output kit writes it. */
const PAGE = '<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="color-scheme" content="light dark"><title>What Cowork did</title>'
  + '<style>body{font-family:sans-serif}@media (prefers-color-scheme:dark){body{background:#000}}</style></head><body><h2 class="title">Cowork prepared the compliance assessment pack</h2>'
  + '<p class="lead">Contoso Manufacturing · Reporting year 1 October 2025 to 30 September 2026 · Site North Environmental Approval</p>'
  + '<p class="headline">20 of the 22 conditions rest on evidence and 5 are potential non-compliances.</p><p class="name">Compliance reports signed evidence-complete</p>'
  + '<h2>What Cowork did</h2><div class="steps"><div class="card step"><h3>Reads the rules</h3><p class="res">22 conditions</p><p>Read the conditions register with its 22 conditions, then the exports, the evidence index and last year\'s report: 10 sources in all. Set aside a draft of this year\'s report rolled forward from last year.</p></div>'
  + '<div class="card step"><h3>Maps to evidence</h3><p class="res">20 of 22 evidenced</p><p>Linked each condition to its monitoring results and evidence, and proposed a status in the register\'s terms.</p></div>'
  + '<div class="card step"><h3>Checks dates and gaps</h3><p class="res">5 failed</p><p>Checked 42 readings against their limits and every notice against its due date.</p></div>'
  + '<div class="card step"><h3>Drafts the pack</h3><p class="res">Report draft</p><p>Drafted the compliance report and 5 queries to owners. Nothing was sent.</p></div></div>'
  + '<div class="people"><p>Owners answer the queries by Friday 27 November 2026</p><p>The head of environment decides each status and signs</p></div></div>'
  + '<h2>The result</h2><p>Text.</p><h2>How to read the files</h2><section><h3>Conditions evidence workbook</h3><ul><li>Open the workbook first: it starts on a Summary sheet.</li></ul></section><h2>Sources</h2><p>Text.</p></body></html>';

const text = (t: string, more: Record<string, unknown> = {}) => ({ type: 'TextBlock', text: t, wrap: true, ...more });
const WELCOME = {
  type: 'AdaptiveCard', version: '1.5', body: [
    text('Help me with my approval conditions compliance report', { size: 'Large', weight: 'Bolder' }), text('I will read the conditions of your approval and draft the compliance report.'),
    text('What I will do', { weight: 'Bolder' }),
    ...[['Reads the rules', 'I read the conditions register, the status terms and last year\'s report.'], ['Maps to evidence', 'I link every condition to its evidence.'],
      ['Checks dates and gaps', 'I check every reading against its limit.'], ['Drafts the pack', 'I draft the report with the gaps and owners.']]
      .map(([t, d]) => ({ type: 'ColumnSet', columns: [{ type: 'Column', width: 'auto', items: [{ type: 'Icon', name: 'Book' }] }, { type: 'Column', items: [text(t, { weight: 'Bolder' }), text(d, { isSubtle: true })] }] })),
    { type: 'ColumnSet', columns: [{ type: 'Column', showBorder: true, items: [{ type: 'Badge', text: 'Excel', style: 'Good' }, text('Conditions evidence workbook'), text('Opens on a Summary sheet')] }] },
  ],
};
const RESULT = {
  type: 'AdaptiveCard', version: '1.5', body: [
    text('Your compliance assessment pack is ready for review', { size: 'Large', weight: 'Bolder' }), text('Contoso Manufacturing · Reporting year 2026 · Site North'),
    { type: 'ColumnSet', columns: [['Conditions evidenced', '20 of 22', 'C-09 and C-15 to close'], ['Potential non-compliances', '5', '3 not compliant'], ['Days to the deadline', '22 days', 'Lodge by 15 December']]
      .map(([l, v, n]) => ({ type: 'Column', showBorder: true, items: [text(l), { type: 'RichTextBlock', inlines: [{ type: 'TextRun', text: v, size: 'ExtraLarge' }] }, text(n, { color: 'Attention' })] })) },
    text('Items for review', { weight: 'Bolder' }),
    { type: 'Table', columns: [{ width: 4 }, { width: 1 }], rows: [
      { type: 'TableRow', cells: [{ type: 'TableCell', items: [text('C-09: Survey shows 0.5 ha outside the footprint, but the clearing log says inside')] }, { type: 'TableCell', items: [{ type: 'Badge', text: 'Conflict', style: 'Attention' }] }] },
      { type: 'TableRow', cells: [{ type: 'TableCell', items: [text('C-01: One reading above the limit, owner Grady Archie')] }, { type: 'TableCell', items: [{ type: 'Badge', text: 'Not compliant', style: 'Attention' }] }] },
    ] },
    text('7 of 15 checks passed, 5 failed and 3 need a look.'), text('Failed: Every reading is compared with its limit in the same unit'),
    text('Not used: Annual compliance report (draft). A draft of this year\'s report rolled forward from last year.'),
    ...[['Excel', 'Contoso Manufacturing - Site North compliance pack.xlsx', 'Open the workbook first.'], ['Word', 'Contoso Manufacturing - Site North compliance pack - report draft.docx', 'The report draft.'],
      ['Web page', 'Contoso Manufacturing - Site North compliance pack - what Cowork did.html', 'What Cowork did, on one page.']]
      .map(([b, n, d]) => ({ type: 'ColumnSet', columns: [{ type: 'Column', width: 'auto', items: [{ type: 'Badge', text: b }] }, { type: 'Column', items: [text(n), text(d)] }] })),
    text('Draft for review. The head of environment approves it. Nothing was sent, posted or changed.'),
  ],
};

const catalogue = () => JSON.parse(readFileSync(repoPath('config', 'scenario-library', 'catalog.json'), 'utf8')) as LibraryCatalog;
const SKILL = 'approval-conditions-compliance-report';

/** The approval conditions skill with small stand-in files for its example run. */
async function standIn(): Promise<MovieSource> {
  const entry = catalogue().skills.find((s) => s.skill === SKILL)!;
  return {
    entry, welcomeCard: WELCOME, resultCard: RESULT, company: 'Contoso Manufacturing', personName: 'Kat',
    outputs: [
      { name: 'Contoso Manufacturing - Site North compliance pack.xlsx', bytes: await workbook() },
      { name: 'Contoso Manufacturing - Site North compliance pack - report draft.docx', bytes: await document() },
      { name: 'Contoso Manufacturing - Site North compliance pack - what Cowork did.html', bytes: Buffer.from(PAGE) },
    ],
    sampleFiles: ['Contoso_Approval_Conditions_Register.xlsx', 'Contoso_Evidence_Index.xlsx', 'About_these_sample_files.md'],
  };
}

/** The skill's own files from a clone of the library, read as scripts/library-movie.mts reads them. */
async function fromClone(root: string): Promise<MovieSource> {
  const folder = path.join(root, 'skills', SKILL);
  const unzip = async (file: string) => {
    const zip = await JSZip.loadAsync(readFileSync(path.join(folder, file)));
    return Promise.all(Object.values(zip.files).filter((f) => !f.dir).map(async (f) => ({ name: f.name, bytes: await f.async('nodebuffer') })));
  };
  const [pkg, output, samples] = await Promise.all([unzip(`${SKILL}.zip`), unzip('example-output.zip'), unzip('sample-files.zip')]);
  const json = (files: { name: string; bytes: Buffer }[], end: string) => JSON.parse(files.find((f) => f.name.endsWith(end))!.bytes.toString('utf8')) as Record<string, unknown>;
  const result = json(output, 'result-card.json');
  const subtitle = (result.body as { type: string; text?: string }[]).filter((b) => b.type === 'TextBlock')[1]?.text ?? '';
  return {
    entry: (JSON.parse(readFileSync(path.join(root, 'catalog.json'), 'utf8')) as LibraryCatalog).skills.find((s) => s.skill === SKILL)!,
    welcomeCard: json(pkg, 'references/welcome-card.json'), resultCard: result, company: subtitle.split(' · ')[0],
    outputs: output.filter((f) => !f.name.endsWith('result-card.json')).map((f) => ({ name: path.basename(f.name), bytes: f.bytes })),
    sampleFiles: samples.map((f) => path.basename(f.name)),
  };
}

const TIMELINE: TimelineInput = {
  prompt: 'Help me with my approval conditions compliance report', titleChars: 160, acts: [6, 5, 5, 5], m2Chars: 420, m4Chars: 180, mcChars: 520,
  wcHeight: 820, rcHeight: 1300, files: 3,
  views: [{ k: 'xl', name: 'Pack.xlsx', left: 101, width: 970, scroll: [977, 1954] }, { k: 'doc', name: 'Report.docx', pages: 17 }, { k: 'html', name: 'What Cowork did.html', headings: 9 }],
  pops: 2, captions: Array.from({ length: 11 }, (_, i) => ({ title: `Caption ${i + 1}`, text: 'Words.' })), status: Array.from({ length: 7 }, () => 'Working through the tricky bits'),
};

describe('the movie’s cards and files', () => {
  it('draws an Adaptive Card in the player’s markup, with every word escaped', () => {
    const html = renderCard({ type: 'AdaptiveCard', body: [text('Ready <b>now</b>', { weight: 'Bolder' }), { type: 'ColumnSet', columns: [{ type: 'Column', showBorder: true, items: [{ type: 'Badge', text: 'Excel', style: 'Good' }] }] },
      { type: 'Table', rows: [{ type: 'TableRow', cells: [{ type: 'TableCell', items: [text('C-01')] }] }] }] });
    expect(html.startsWith('<div class="ac-card ">')).toBe(true);
    expect(html).toContain('Ready &lt;b&gt;now&lt;/b&gt;');
    expect(html).toContain('<div class="ac-col bordered"');
    expect(html).toContain('class="ac-badge');
    expect(html).toContain('<table class="ac-table"');
  });

  it('draws a workbook’s open sheet from its cells, widths, merges and fills, with its tabs', async () => {
    const wb = await readWorkbook(await workbook());
    const v = sheetView(wb, 0);
    expect(v.html).toContain('id="v-0"');
    expect(v.html).toContain('Compliance assessment pack');
    expect(v.html).toMatch(/width:199\.8px">B</);
    expect(v.html.toLowerCase()).toContain('#0f6cbd');
    expect(v.html).toContain('>Summary<');
    expect(v.html).toContain('>Items<');
    expect(v.scroll[1]).toBeGreaterThanOrEqual(v.scroll[0]);
  });

  it('draws a Word document’s pages from its styles, paragraphs and tables', async () => {
    const { doc } = await readDocument(await document());
    const v = docView(doc, 1, new Map());
    expect(v.pages).toBe(1);
    expect(v.html).toContain('id="wdpages-1"');
    expect(v.html).toContain('Compliance report draft');
    expect(v.html).toContain('>Compliant<');
  });

  it('draws a deck as the library’s viewer shows it: seven slides in the rail and five in turn', async () => {
    const v = await deckView(await readDeck(await deck(9)), 1, async () => 'data:image/png;base64,AA==');
    expect(v.shown).toEqual([0, 1, 3, 4, 6]);
    expect(v.total).toBe(9);
    expect(v.thH).toBe(97.4);
    expect(v.html).toContain('Slide 1 of 9');
    expect(v.html.match(/class="pp-th"/g)).toHaveLength(7);
    expect(v.html.match(/class="pp-slide"/g)).toHaveLength(5);
    expect(v.defs).toContain('id="sl-1-6"');
    expect(v.defs).not.toContain('id="sl-1-7"');
    expect(v.defs).toContain('Slide 2 &amp; its title');
    expect(v.defs.toLowerCase()).toContain('fill="#0f6cbd"');
  });

  it('steps a chart’s axis as LibreOffice does: the smallest of 1, 2 or 5 a power of ten that needs ten steps at most', () => {
    expect(niceAxis(0, 36)).toEqual({ min: 0, max: 40, step: 5 });
    expect(niceAxis(22000, 31000)).toMatchObject({ step: 1000, max: 32000 });
    expect(niceAxis(0, 4, 1)).toMatchObject({ step: 1 });
  });
});

describe('the movie’s words', () => {
  it('turns a step’s detail into the lines Cowork shows while it works', () => {
    expect(actionsFrom('Read the conditions register with its 22 conditions, then the exports, the evidence index and last year\'s report: 10 sources in all. '
      + 'Set aside a draft of this year\'s report rolled forward from last year and the guide to the sample files.')).toEqual([
      'Reading the conditions register with its 22 conditions and the exports', 'Reading the evidence index and last year\'s report',
      'Setting aside a draft of this year\'s report rolled forward from last year',
    ]);
    expect(actionsFrom('Built the base view from the live deals, kept 1 proposed deal out of the base and tied October actual cash to the forecast.')).toEqual([
      'Building the base view from the live deals', 'Keeping 1 proposed deal out of the base', 'Tying October actual cash to the forecast',
    ]);
    expect(actionsFrom('Drafted 5 queries to owners and 2 letters to the regulator. Nothing was sent.')).toEqual(['Drafting 5 queries to owners and 2 letters to the regulator, none of them sent']);
    expect(actionsFrom('I check units, signs, mapping and plan versions, and agree every line to the reported P&L.', true)).toEqual([
      'Checking units, signs, mapping and plan versions', 'Agreeing every line to the reported P&L',
    ]);
  });

  it('keeps a line to one line, cut at the end of a list item and never after a dangling word', () => {
    const line = fit('Checking every reading against its limit, every series for missing results and every notice against its due date');
    expect(line).toBe('Checking every reading against its limit and every series for missing results');
    expect(fit('Writing 9 notes in the manager\'s voice, each opening with the customer\'s own words where there are any')).toBe('Writing 9 notes in the manager\'s voice');
  });

  it('reads verbs and topics as the library writes them', () => {
    expect(['linked', 'set', 'tied', 'drafted', 'read'].map(ingForm)).toEqual(['linking', 'setting', 'tying', 'drafting', 'reading']);
    expect(['hundred', 'speed', 'report'].map(ingForm)).toEqual([null, null, null]);
    expect(['tie', 'map', 'write', 'agree', 'table'].map(presentIng)).toEqual(['tying', 'mapping', 'writing', 'agreeing', null]);
    expect(topicOf('Help me with my approval conditions compliance report')).toBe('Approval Conditions Compliance Report');
    expect(topicOf('Help me review our lease obligations', 'lease-obligation-review')).toBe('Lease Obligation Review');
    expect(topicOf('Help me respond to an enterprise tender', 'enterprise-tender-response')).toBe('Enterprise Tender Response');
    expect(topicOf('Help me check that a change\'s design matches its specification', 'design-to-specification-check')).toBe('Design-to-Specification Check');
    expect(topicOf('Help me with tender clarifications and bid leveling')).toBe('Tender Clarifications and Bid Levelling');
  });

  it('writes the captions in the library’s voice and names no one but the person who asks', async () => {
    const plan = await moviePlan(await standIn());
    const s = plan.script;
    expect(s.title).toBe('Cowork demo: Help me with my approval conditions compliance report');
    expect(s.captions[0].text).toBe('Kat, an environmental approvals specialist, asks Cowork as she would ask a colleague.');
    expect(s.captions[2].title).toBe('She chooses the information');
    expect(s.welcome).toBe('Welcome. I will prepare your approval conditions compliance report in four steps, and you stay in charge throughout.');
    expect(s.acts.flat().join(' ')).not.toMatch(/Grady/);
    expect(s.acts.every((a) => a.length >= 3 && a.every((l) => l.length <= 78))).toBe(true);
    expect(plan.parts.convo).toContain(renderCard(RESULT));
  });
});

describe('the movie’s timeline', () => {
  it('runs the library’s beats in order, as long as the library’s movies, and the same every time', () => {
    const tl = buildTimeline(TIMELINE);
    expect(buildTimeline(TIMELINE)).toEqual(tl);
    expect(tl.dur).toBeGreaterThanOrEqual(96.25);
    expect(tl.dur).toBeLessThan(115);
    expect(tl.dur).toBeCloseTo(tl.endA + 7.2, 3);
    const v = tl.views;
    expect(v.map((x) => x.k)).toEqual(['xl', 'doc', 'html']);
    for (let i = 1; i < v.length; i++) expect(v[i].a).toBeCloseTo(v[i - 1].b + 1.2, 3);
    expect(v[0].scroll.map((s) => s.y)).toEqual([0, 977, 1954]);
    for (const b of tl.blocks) if (b.ok !== undefined) expect(b.ok).toBeGreaterThan(b.at);
    const caps = tl.caps as { a: number; b: number }[];
    expect(caps).toHaveLength(11);
    for (let i = 0; i < caps.length; i++) { expect(caps[i].b).toBeGreaterThan(caps[i].a); if (i) expect(caps[i].a).toBeGreaterThanOrEqual(caps[i - 1].b); }
    expect(movieClock(tl.dur)).toMatch(/^1:\d\d$/);
  });

  it('shows a deck’s slides at the library’s pace', () => {
    const tl = buildTimeline({ ...TIMELINE, views: [TIMELINE.views[0], { k: 'ppt', name: 'Deck.pptx', slides: [0, 1, 3, 4, 6], total: 14, thH: 97.4, railH: 620 }, TIMELINE.views[2]] });
    const ppt = tl.views[1];
    const pace = (tl.views[0].b - tl.views[0].a) / 7.035;
    expect(ppt.slides!.map((s) => Math.round((s.t - ppt.a) / pace * 100) / 100)).toEqual([0, 2.41, 4.02, 5.63, 7.24]);
    expect((ppt.b - ppt.a) / pace).toBeCloseTo(9.55, 2);
    expect(ppt.total).toBe(14);
  });

  it('escapes the page’s words and keeps the timeline inside its script', async () => {
    const plan = await moviePlan(await standIn());
    const tl = buildTimeline({ ...plan.input, captions: [{ title: '</script><b>x', text: 'y' }] });
    const html = moviePage({ ...plan.parts, title: 'A <title>', titlecard: '' }, tl);
    expect(html).toContain('<title>A &lt;title&gt;</title>');
    expect(html).not.toContain('</script><b>x');
    expect(html).not.toMatch(/\s(?:src|href)="https?:/);
  });
});

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe.runIf(!!chromiumPath())('a promoted skill’s movie, in Chromium', () => {
  it('plays from start to end without an error, within the library’s size, with a 1280 by 720 poster', { timeout: 60_000 }, async () => {
    const clone = process.env.STUDIO_LIBRARY_CLONE;
    const source = clone && existsSync(path.join(clone, 'skills', SKILL)) ? await fromClone(clone) : await standIn();
    const movie = await buildMovie(source);
    expect(Buffer.byteLength(movie.html, 'utf8')).toBeLessThanOrEqual(MAX_MOVIE_BYTES);
    expect(movie.html).not.toMatch(/\ssrc="https?:|url\(\s*['"]?https?:/);
    expect(movie.length).toBe(movieClock(movie.seconds));
    expect(movie.seconds).toBeGreaterThan(72);
    expect(movie.poster.subarray(0, 8).equals(PNG)).toBe(true);
    expect([movie.poster.readUInt32BE(16), movie.poster.readUInt32BE(20)]).toEqual([1280, 720]);

    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ executablePath: chromiumPath() ?? undefined });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.setContent(movie.html, { waitUntil: 'load' });
      await page.waitForFunction("document.body.classList.contains('ready')");
      // Scripts run in the page are passed as text, so that no helper a bundler adds to compiled functions is missing there.
      const drawn = await page.evaluate('(() => { let n = 0; for (let t = 0; t <= window.__TL.dur; t += 1) { window.__seek(t); n++; } return n; })()') as number;
      expect(drawn).toBe(Math.floor(movie.seconds) + 1);
      expect(errors).toEqual([]);
    } finally {
      await browser.close();
    }
  });
});
