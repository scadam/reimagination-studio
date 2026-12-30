'use client';

import type PptxGenJS from 'pptxgenjs';
import { browserRaster } from '@/lib/deck/raster-browser';
import { buildDiagramDeck, fileSlug } from '@/lib/deck/slides';
import { isRtl } from '@/lib/i18n/locales';
import type { Diagram, Workshop } from '@/lib/model';
import type { useT } from './i18n';

// A diagram's slide is drawn by lib/deck/slides.ts, which the server uses too; here it is drawn on a canvas and downloaded. The one deck is
// drawn on the Studio (the Downloads tab fetches it), because it carries the workshop pack's data, which lives there.

type I18n = ReturnType<typeof useT>;

/** A text's options as pptxgenjs keeps them on the objects of a slide or a layout until the file is written. */
type TextOptions = Partial<Pick<PptxGenJS.TextPropsOptions, 'align' | 'rtlMode' | 'charSpacing'>>;
type Drawn = { _type?: string; text?: unknown; options?: TextOptions | null };

/**
 * A deck in a language written right to left (Hebrew, Arabic), as lib/deck/package.ts's rightToLeftDeck turns the decks the server draws:
 * every paragraph runs from the right, with left and right alignment swapped (left is the default), and PowerPoint opens it right to left.
 * The shapes and the flow of the map stay where they are. In Arabic the letter spacing is taken out: it would pull the joined letters apart.
 */
export function rightToLeft(pptx: PptxGenJS, o: { arabic?: boolean } = {}) {
  const turn = (opts?: TextOptions | null) => {
    if (!opts) return;
    opts.rtlMode = true;
    opts.align = !opts.align || opts.align === 'left' ? 'right' : opts.align === 'right' ? 'left' : opts.align;
    if (o.arabic) delete opts.charSpacing;
  };
  // pptxgenjs has no public way back to the texts it holds; its slides and layouts keep them until the file is written.
  const parts = pptx as unknown as { _slides?: { _slideObjects?: Drawn[] }[]; _slideLayouts?: { _slideObjects?: Drawn[] }[] };
  for (const part of [...(parts._slides ?? []), ...(parts._slideLayouts ?? [])]) {
    for (const drawn of part._slideObjects ?? []) {
      if (drawn._type !== 'text' && drawn._type !== 'placeholder') continue;
      turn(drawn.options);
      // Each run's paragraph is written from its own options (a single string shares the text's).
      if (Array.isArray(drawn.text)) for (const run of drawn.text as { options?: TextOptions | null }[]) if (run.options !== drawn.options) turn(run.options);
    }
  }
  pptx.rtlMode = true;
}

/** One diagram as a slide, for the diagram tab's PowerPoint button; in Hebrew and Arabic its words read right to left. */
export async function diagramDeck(d: Diagram, title: string, i18n: I18n, file: string, w: Workshop) {
  const pptx = await buildDiagramDeck(d, title, i18n, w, browserRaster);
  if (isRtl(i18n.locale)) rightToLeft(pptx, { arabic: i18n.locale.startsWith('ar') });
  await pptx.writeFile({ fileName: `${fileSlug(file) || 'diagram'}.pptx` });
}
