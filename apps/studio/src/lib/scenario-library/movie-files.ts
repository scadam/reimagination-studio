/**
 * The run's output files as the movie shows them: which files it opens (the workbook, the Word document or deck, and the "What Cowork
 * did" page, in that order, as the library's movies open them), each drawn in its viewer pane from the file itself, and what the
 * timeline needs to know about each (where its content sits, how many pages, how many headings).
 */
import { deckView, readDeck } from './movie-deck';
import { docView, readDocument } from './movie-doc';
import { htmlView, kindOf, pageSource, type ShownFile } from './movie-page';
import { readWorkbook, sheetView } from './movie-sheet';
import type { TimelineInput } from './movie-timeline';

/** A picture made small enough for the movie: the bytes of the original and the width it is shown at, in points, give a data URL. */
export type Shrink = (bytes: Buffer, widthPt: number, mime: string) => Promise<string>;

/** The views of the files the movie opens: their panes, the symbols a deck's slides are drawn from, the embedded pages, the files in order, and what the timeline needs. */
export type FileViews = { panes: string; defs: string; sources: string; shown: ShownFile[]; timeline: TimelineInput['views']; pageHtml: string; texts: string[] };

const base = (name: string) => name.split('/').pop() ?? name;

/** Chooses the files the movie shows (at most a workbook, a document or deck, and a web page) and draws each in its pane. */
export async function fileViews(outputs: { name: string; bytes: Buffer }[], shrink: Shrink): Promise<FileViews> {
  const files = outputs.map((o) => ({ ...o, name: base(o.name), kind: kindOf(base(o.name)) })).filter((o) => o.kind !== 'other' && o.name !== 'result-card.json');
  const pages = files.filter((o) => o.kind === 'html');
  const page = pages.find((o) => /what cowork did/i.test(o.name)) ?? pages[0];
  const sheet = files.find((o) => o.kind === 'excel');
  const doc = files.find((o) => o.kind === 'word') ?? files.find((o) => o.kind === 'powerpoint');
  const chosen = [sheet, doc, page].filter((x): x is NonNullable<typeof x> => !!x);
  const panes: string[] = [], defs: string[] = [], sources: string[] = [], timeline: TimelineInput['views'] = [], texts: string[] = [];
  const shown: ShownFile[] = [];
  let pageHtml = '';
  for (const f of chosen) {
    const i = shown.length;
    if (f.kind === 'excel') {
      const wb = await readWorkbook(f.bytes);
      const v = sheetView(wb, i);
      panes.push(v.html);
      timeline.push({ k: 'xl', name: f.name, left: v.left, width: v.width, scroll: v.scroll });
      for (const c of wb.sheet.cells.values()) texts.push(c.runs.map((r) => r.text).join(''));
    } else if (f.kind === 'word') {
      const { doc: d, zip } = await readDocument(f.bytes);
      const pictures = new Map<string, { href: string }>();
      for (const [rid, img] of d.images) {
        const bytes = await zip.file(img.path)?.async('nodebuffer');
        if (bytes) pictures.set(rid, { href: await shrink(bytes, d.page.w - d.page.left - d.page.right, img.mime) });
      }
      const v = docView(d, i, pictures);
      panes.push(v.html);
      timeline.push({ k: 'doc', name: f.name, pages: v.pages });
      const walk = (blocks: typeof d.blocks) => { for (const b of blocks) { if (b.kind === 'p') texts.push(b.runs.map((r) => r.text).join('')); else for (const r of b.rows) for (const c of r.cells) walk(c.blocks); } };
      walk(d.blocks);
    } else if (f.kind === 'powerpoint') {
      const v = await deckView(await readDeck(f.bytes), i, shrink);
      if (!v.total) continue;
      panes.push(v.html);
      defs.push(v.defs);
      timeline.push({ k: 'ppt', name: f.name, slides: v.shown, total: v.total, thH: v.thH, railH: v.railH });
      texts.push(...v.texts);
    } else if (f.kind === 'html') {
      pageHtml = f.bytes.toString('utf8');
      panes.push(htmlView(i, f.name));
      sources.push(pageSource(pageHtml, `src-${i}`));
      timeline.push({ k: 'html', name: f.name, headings: (pageHtml.match(/<h2[\s>]/g) ?? []).length });
    } else continue;
    shown.push({ name: f.name, kind: f.kind });
  }
  return { panes: panes.join(''), defs: defs.join(''), sources: sources.join(''), shown, timeline, pageHtml, texts };
}
