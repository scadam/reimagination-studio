import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import { describe, expect, it } from 'vitest';
import { rightToLeft } from './deck';

/** A one-slide deck like the diagram's: a footer on its master, an eyebrow, a box of runs, a centred badge and a right-aligned figure. */
async function deck(turn?: { arabic?: boolean }) {
  const pptx = new PptxGenJS();
  pptx.defineSlideMaster({ title: 'STUDIO', objects: [{ text: { text: 'Adventure Works', options: { x: 0.5, y: 7, w: 10, h: 0.2 } } }] });
  const s = pptx.addSlide({ masterName: 'STUDIO' });
  s.addText('ON THE WAY', { x: 1, y: 0.5, w: 4, h: 0.3, charSpacing: 3 });
  s.addText([{ text: 'مراجعة', options: { breakLine: true } }, { text: 'تحقق من الأرقام' }], { x: 1, y: 2, w: 4, h: 1 });
  s.addText('MCP App', { x: 1, y: 3, w: 1, h: 0.3, align: 'center' });
  s.addText('42', { x: 1, y: 4, w: 1, h: 0.3, align: 'right' });
  s.addShape(pptx.ShapeType.roundRect, { x: 6, y: 2, w: 2, h: 1 });
  if (turn) rightToLeft(pptx, turn);
  const zip = await JSZip.loadAsync((await pptx.write({ outputType: 'nodebuffer' })) as Buffer);
  const read = (name: string) => zip.file(name)!.async('string');
  const layouts = await Promise.all(Object.keys(zip.files).filter((n) => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(n)).map(read));
  return { slide: await read('ppt/slides/slide1.xml'), layout: layouts.find((x) => x.includes('Adventure Works'))!, presentation: await read('ppt/presentation.xml') };
}
const paragraphs = (xml: string) => [...xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)].map((m) => m[1]);
const places = (xml: string) => [...xml.matchAll(/<a:off\b[^>]*\/>/g)].map((m) => m[0]);

describe('the diagram deck right to left', () => {
  it('turns every paragraph right to left and swaps left and right, keeping centred text and every shape where it is', async () => {
    const ltr = await deck(), rtl = await deck({ arabic: true });
    for (const p of paragraphs(rtl.slide)) expect(p).toMatch(/^<a:pPr\b[^>]*\srtl="1"/);
    const [eyebrow, chip, label, badge, figure] = paragraphs(rtl.slide);
    for (const p of [eyebrow, chip, label]) expect(p).toMatch(/^<a:pPr\b[^>]*\salgn="r"/);
    expect(badge).toMatch(/^<a:pPr\b[^>]*\salgn="ctr"/);
    expect(figure).toMatch(/^<a:pPr\b[^>]*\salgn="l"/);
    expect(paragraphs(rtl.layout).join('')).toMatch(/<a:pPr\b[^>]*\srtl="1"/);
    expect(rtl.presentation).toMatch(/<p:presentation\b[^>]*\srtl="1"/);
    expect(places(rtl.slide)).toEqual(places(ltr.slide));
  });

  it('takes the letter spacing out of Arabic only', async () => {
    expect((await deck({ arabic: true })).slide).not.toMatch(/\sspc="/);
    expect((await deck({ arabic: false })).slide).toMatch(/\sspc="300"/);
  });

  it('leaves a left-to-right deck as it was', async () => {
    const ltr = await deck();
    expect(`${ltr.slide}${ltr.layout}${ltr.presentation}`).not.toMatch(/\srtl="1"/);
    expect(paragraphs(ltr.slide)[0]).not.toMatch(/algn=/);
  });
});
