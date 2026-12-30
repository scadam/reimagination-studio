import JSZip from 'jszip';

// A Word document written from nothing: a title, a subtitle and blocks of headings, paragraphs, bullets and tables, in the styles Word
// has for them (Title, Heading 1-3, List Paragraph), so it reads as a document written in Word. For the synthetic documents of a demo:
// nothing in it is random or dated, so the same input gives the same bytes.

/** A block of the document's body: a heading (level 1 to 3), a paragraph, a bulleted list or a table with its column headings. */
export type DocBlock =
  | { kind: 'heading'; text: string; level?: 1 | 2 | 3 }
  | { kind: 'paragraph'; text: string } // **bold** spans become bold runs
  | { kind: 'bullets'; items: string[] } // **bold** spans allowed in items
  | { kind: 'table'; columns: string[]; rows: string[][] };
/** What a document is written from: a title, an optional subtitle, the blocks, and its language (en-GB by default), author and footer. */
export type DocxInput = { title: string; subtitle?: string; blocks: DocBlock[]; language?: string; author?: string; footer?: string };

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
const DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const STAMP = '2026-01-01T00:00:00Z';
const MARGIN = 1440;
const HEADER_FILL = 'DCE6F2';
const LANGUAGE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/;
/** Languages written right to left: their paragraphs, tables and page run from the right. */
const RIGHT_TO_LEFT = /^(ar|he)(-|$)/i;
const WIDE = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6\u{1F300}-\u{1FAFF}\u{20000}-\u{3FFFD}]/u;
const ENTITY: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

/** Text as XML 1.0 can hold it: the control characters it does not allow, U+FFFE, U+FFFF and lone surrogates are dropped. */
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF\u{D800}-\u{DFFF}]/gu, '');
const esc = (s: string) => clean(s).replace(/[&<>"']/g, (c) => ENTITY[c]);
/** Whether there is anything to see in some text. */
const visible = (s: string | undefined): s is string => typeof s === 'string' && clean(s).trim() !== '';

/** A run of text. Line breaks and tabs become Word's own, so they show as they were typed. */
function run(text: string, bold = false): string {
  const inner = clean(text).replace(/\r\n?/g, '\n').split(/([\n\t])/).filter(Boolean)
    .map((p) => (p === '\n' ? '<w:br/>' : p === '\t' ? '<w:tab/>' : `<w:t xml:space="preserve">${esc(p)}</w:t>`)).join('');
  return inner ? `<w:r>${bold ? '<w:rPr><w:b/><w:bCs/></w:rPr>' : ''}${inner}</w:r>` : '';
}

/** Text whose **bold** spans become bold runs. A ** with nothing to pair with stays as it is. */
function inline(text: string): string {
  let out = '';
  let at = 0;
  for (const m of text.matchAll(/\*\*([\s\S]+?)\*\*/g)) {
    out += run(text.slice(at, m.index)) + run(m[1], true);
    at = m.index! + m[0].length;
  }
  return out + run(text.slice(at));
}

const para = (runs: string, props = '') => `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${runs}</w:p>`;
const styled = (id: string) => `<w:pStyle w:val="${id}"/>`;
const BULLET = `${styled('ListParagraph')}<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>`;

/** About how many characters wide text is on its longest line, a wide (CJK, emoji) character counting as two. */
function widthOf(text: string): number {
  let most = 0;
  for (const line of text.split(/\r\n?|\n/)) {
    let n = 0;
    for (const ch of line) n += WIDE.test(ch) ? 2 : 1;
    most = Math.max(most, n);
  }
  return most;
}

/** A total shared in proportion to some weights, in whole numbers that add up to it. */
function share(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const parts = weights.map((w) => Math.floor((total * w) / sum));
  parts[parts.length - 1] += total - parts.reduce((a, b) => a + b, 0);
  return parts;
}

/** A table across the page: a shaded, bold header row that repeats on each page, then the rows, each made as long as the header. */
function table(columns: string[], rows: string[][], width: number, rtl = false): string {
  const heads = columns.map((c) => String(c ?? ''));
  const body = rows.map((row) => heads.map((_, i) => String(row[i] ?? '')));
  // Wider columns for longer text, within limits, so a column of short codes is not as wide as one of sentences.
  const widths = share(width, heads.map((h, i) => Math.min(40, Math.max(6, body.reduce((most, row) => Math.max(most, widthOf(row[i])), widthOf(h))))));
  const cell = (text: string, i: number, head: boolean) =>
    `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>${head ? `<w:shd w:val="clear" w:color="auto" w:fill="${HEADER_FILL}"/>` : ''}</w:tcPr><w:p>${run(text, head)}</w:p></w:tc>`;
  return `<w:tbl><w:tblPr><w:tblStyle w:val="StudioTable"/>${rtl ? '<w:bidiVisual/>' : ''}<w:tblW w:w="5000" w:type="pct"/><w:tblLayout w:type="fixed"/>`
    + '<w:tblLook w:val="0620" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/></w:tblPr>'
    + `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`
    + `<w:tr><w:trPr><w:tblHeader/></w:trPr>${heads.map((h, i) => cell(h, i, true)).join('')}</w:tr>`
    + body.map((row) => `<w:tr>${row.map((c, i) => cell(c, i, false)).join('')}</w:tr>`).join('')
    + '</w:tbl>';
}

/** The title, the subtitle and then the blocks in order; one with nothing to see is left out. */
function blocks(input: DocxInput, width: number, rtl: boolean): string {
  const out: string[] = [];
  if (visible(input.title)) out.push(para(run(input.title), styled('Title')));
  if (visible(input.subtitle)) out.push(para(run(input.subtitle), styled('Subtitle')));
  for (const block of input.blocks) {
    if (block.kind === 'heading') {
      if (visible(block.text)) out.push(para(run(block.text), styled(`Heading${block.level === 2 || block.level === 3 ? block.level : 1}`)));
    } else if (block.kind === 'paragraph') {
      if (visible(block.text)) out.push(para(inline(block.text)));
    } else if (block.kind === 'bullets') {
      for (const item of block.items) if (visible(item)) out.push(para(inline(item), BULLET));
    } else if (block.kind === 'table') {
      const n = block.columns.length;
      // The empty paragraph after a table keeps what follows off its border, and keeps Word from joining two tables into one.
      if (n && [...block.columns, ...block.rows.flatMap((row) => row.slice(0, n))].some((c) => visible(String(c ?? '')))) out.push(table(block.columns, block.rows, width, rtl), '<w:p/>');
    }
  }
  return out.join('') || '<w:p/>';
}

const border = (side: string) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`;
const heading = (level: number, size: number, before: number, after: number, color: string) =>
  `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/>`
  + `<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="${before}" w:after="${after}"/><w:outlineLvl w:val="${level - 1}"/></w:pPr>`
  + `<w:rPr><w:b/><w:bCs/><w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;

/**
 * The styles: Aptos 11 pt, with no East Asian font named so that Word picks one for the language, and Arial for Hebrew and Arabic text
 * (Aptos has neither). The spacing between paragraphs is in the defaults rather than in Normal, so that the table style can take it out
 * of table cells. Right to left, Normal (and so every paragraph style) runs from the right.
 */
const styles = (lang: string, rtl = false) => `${DECL}<w:styles xmlns:w="${W}"><w:docDefaults>`
  + `<w:rPrDefault><w:rPr><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos"${rtl ? ' w:cs="Arial"' : ''}/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang ${lang}/></w:rPr></w:rPrDefault>`
  + '<w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="278" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
  + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/>${rtl ? '<w:pPr><w:bidi/></w:pPr>' : ''}</w:style>`
  + '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>'
  + '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/>'
  + '<w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>'
  + '<w:style w:type="numbering" w:default="1" w:styleId="NoList"><w:name w:val="No List"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/></w:style>'
  + '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="10"/><w:qFormat/>'
  + '<w:pPr><w:spacing w:after="80" w:line="240" w:lineRule="auto"/><w:contextualSpacing/></w:pPr><w:rPr><w:color w:val="0F1725"/><w:kern w:val="28"/><w:sz w:val="52"/><w:szCs w:val="52"/></w:rPr></w:style>'
  + '<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="11"/><w:qFormat/>'
  + '<w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:color w:val="595959"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>'
  + heading(1, 32, 360, 120, '123D70') + heading(2, 26, 240, 80, '1356A0') + heading(3, 24, 200, 60, '293E56')
  + '<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="34"/><w:qFormat/><w:pPr><w:ind w:left="720"/><w:contextualSpacing/></w:pPr></w:style>'
  + '<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/>'
  + '<w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:color w:val="595959"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>'
  + '<w:style w:type="table" w:styleId="StudioTable"><w:name w:val="Studio Table"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="39"/>'
  + '<w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>'
  + `<w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders>`
  + '<w:tblCellMar><w:top w:w="57" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="57" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr>'
  + `<w:tblStylePr w:type="firstRow"><w:rPr><w:b/><w:bCs/></w:rPr><w:trPr><w:tblHeader/></w:trPr><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="${HEADER_FILL}"/></w:tcPr></w:tblStylePr></w:style>`
  + '</w:styles>';

/** One list of real bullets, with every level Word may indent an item to. */
const NUMBERING = `${DECL}<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>`
  + Array.from({ length: 9 }, (_, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="${['\u2022', '\u25E6', '\u25AA'][i % 3]}"/>`
    + `<w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`).join('')
  + '</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>';

const settings = (lang: string) => `${DECL}<w:settings xmlns:w="${W}"><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/>`
  + `<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><w:themeFontLang ${lang}/></w:settings>`;

const core = (title: string, author: string) => `${DECL}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" `
  + 'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
  + `${visible(title) ? `<dc:title>${esc(title)}</dc:title>` : ''}<dc:creator>${esc(author)}</dc:creator><cp:lastModifiedBy>${esc(author)}</cp:lastModifiedBy>`
  + `<dcterms:created xsi:type="dcterms:W3CDTF">${STAMP}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${STAMP}</dcterms:modified></cp:coreProperties>`;

const APP = `${DECL}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">`
  + '<Application>Reimagination Studio</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop><LinksUpToDate>false</LinksUpToDate><SharedDoc>false</SharedDoc><HyperlinksChanged>false</HyperlinksChanged></Properties>';

const rels = (list: [type: string, target: string][]) => `${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
  + list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${type}" Target="${target}"/>`).join('') + '</Relationships>';

const TYPES: Record<string, string> = {
  'docProps/core.xml': 'application/vnd.openxmlformats-package.core-properties+xml',
  'docProps/app.xml': 'application/vnd.openxmlformats-officedocument.extended-properties+xml',
  'word/document.xml': `${WML}.document.main+xml`,
  'word/styles.xml': `${WML}.styles+xml`,
  'word/settings.xml': `${WML}.settings+xml`,
  'word/numbering.xml': `${WML}.numbering+xml`,
  'word/footer1.xml': `${WML}.footer+xml`,
};

/** A Word document (.docx) of a title, an optional subtitle and the blocks, in the language given (en-GB unless one is); right to left in Hebrew and Arabic. */
export async function makeDocx(input: DocxInput): Promise<Buffer> {
  const language = input.language && LANGUAGE.test(input.language) ? input.language : 'en-GB';
  const rtl = RIGHT_TO_LEFT.test(language);
  const lang = `w:val="${language}"${/^(ja|ko|zh)(-|$)/i.test(language) ? ` w:eastAsia="${language}"` : ''}${rtl ? ` w:bidi="${language}"` : ''}`;
  // US Letter where it is the usual paper; A4 everywhere else.
  const page = /-(US|CA|MX)$/i.test(language) ? { w: 12240, h: 15840 } : { w: 11906, h: 16838 };
  const author = clean(input.author ?? '').trim() || 'Reimagination Studio';
  const footer = visible(input.footer) ? input.footer : undefined;
  const document = `${DECL}<w:document xmlns:w="${W}" xmlns:r="${R}"><w:body>${blocks(input, page.w - 2 * MARGIN, rtl)}<w:sectPr>`
    + `${footer ? '<w:footerReference w:type="default" r:id="rId4"/>' : ''}<w:pgSz w:w="${page.w}" w:h="${page.h}"/>`
    + `<w:pgMar w:top="${MARGIN}" w:right="${MARGIN}" w:bottom="${MARGIN}" w:left="${MARGIN}" w:header="708" w:footer="708" w:gutter="0"/>`
    + `<w:cols w:space="708"/>${rtl ? '<w:bidi/>' : ''}<w:docGrid w:linePitch="360"/></w:sectPr></w:body></w:document>`;
  const parts: [string, string][] = [
    ['_rels/.rels', rels([[`${R}/officeDocument`, 'word/document.xml'], ['http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], [`${R}/extended-properties`, 'docProps/app.xml']])],
    ['docProps/core.xml', core(input.title, author)],
    ['docProps/app.xml', APP],
    ['word/document.xml', document],
    ['word/_rels/document.xml.rels', rels([[`${R}/styles`, 'styles.xml'], [`${R}/settings`, 'settings.xml'], [`${R}/numbering`, 'numbering.xml'], ...(footer ? [[`${R}/footer`, 'footer1.xml'] as [string, string]] : [])])],
    ['word/styles.xml', styles(lang, rtl)],
    ['word/settings.xml', settings(lang)],
    ['word/numbering.xml', NUMBERING],
  ];
  if (footer) parts.push(['word/footer1.xml', `${DECL}<w:ftr xmlns:w="${W}" xmlns:r="${R}">${para(run(footer), styled('Footer'))}</w:ftr>`]);
  parts.unshift(['[Content_Types].xml', `${DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    + parts.filter(([name]) => TYPES[name]).map(([name]) => `<Override PartName="/${name}" ContentType="${TYPES[name]}"/>`).join('') + '</Types>']);
  // Every part dated the same and no folder entries (JSZip would date those now), so the bytes are the same each time.
  const zip = new JSZip();
  for (const [name, xml] of parts) zip.file(name, xml, { date: new Date(STAMP), createFolders: false });
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
