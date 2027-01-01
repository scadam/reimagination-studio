import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chromiumPath } from '../production/binaries';
import { scenariosDir } from '../scenarios/catalog';
import { filmBrandOf } from './brand';
import { filmDocument } from './page';

/**
 * A film's words are written by a model from the workshop, and the engine sets its text with innerHTML: every field must be escaped.
 * Every text field of real library films carries an HTML payload; each film is drawn through its whole timeline, in the player and in
 * render mode, and no script may run and no element may appear. Opt-in, as it needs Chromium: STUDIO_FILM_SMOKE=1.
 */
const PAY = '<img src=x onerror="window.__xss=(window.__xss||0)+1"><b class=xssb>B</b>';
// Keys whose values the engine reads as names (types, icons, colours), not as words to show.
const KEEP = new Set(['type', 'kind', 'icon', 'tone', 'accent', 'app', 'shape', 'ext', 'beat', 'mark', 'look', 'theme', 'layout', 'variant']);
const poison = (v: unknown, key = ''): unknown =>
  typeof v === 'string' ? (KEEP.has(key) ? v : `${v}${PAY}`)
    : Array.isArray(v) ? v.map((x) => poison(x, key))
      : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, poison(x, k)])) : v;

describe.runIf(process.env.STUDIO_FILM_SMOKE === '1')('a film draws every word as text', () => {
  it('runs no script and adds no element from any field of the spec, the narration or the titles', { timeout: 300_000 }, async () => {
    const { chromium } = await import('playwright-core');
    const films = JSON.parse(readFileSync(scenariosDir('films.json'), 'utf8')) as Record<string, { spec: Record<string, unknown> }>;
    const ids = Object.keys(films);
    const browser = await chromium.launch({ executablePath: chromiumPath() ?? undefined });
    try {
      for (const id of [ids[0], ids[Math.floor(ids.length / 2)]]) {
        for (const mode of ['player', 'render'] as const) {
          const html = filmDocument({
            mode, customer: `Cust${PAY}`, sub: `Sub${PAY}`, fonts: [],
            kit: { title: `T${PAY}`, locale: 'en-GB', film: poison(films[id].spec) as never, narration: [{ beat: 'today', text: `N${PAY}` }, { beat: 'result', text: `R${PAY}` }] },
            // The organisation's name is drawn in their colours, in the head and on the end card.
            brand: filmBrandOf({ accent: '#6D2077', palette: ['#00A0AF'] }, undefined, `Cust${PAY}`),
          });
          const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
          await page.setContent(html, { waitUntil: 'load' });
          const drawn = await page.evaluate(async () => {
            type Api = { ready?: Promise<{ duration: number }>; renderAt?: (s: number) => void; start?: () => void; pause?: () => void; draw?: (s: number) => void; timeline?: () => { duration: number } | null };
            const f = (window as unknown as { __film: Api }).__film;
            let tl: { duration: number } | null | undefined;
            if (f.ready && f.renderAt) tl = await f.ready;
            else {
              f.start?.();
              for (let i = 0; i < 100 && !(tl = f.timeline?.()); i++) await new Promise((r) => setTimeout(r, 100));
              f.pause?.();
            }
            if (!tl) return -1;
            for (let s = 0; s <= tl.duration; s += 0.5) (f.renderAt ?? f.draw)!(s);
            return tl.duration;
          });
          expect(drawn, `${id} ${mode}`).toBeGreaterThan(30);
          await page.waitForTimeout(300);
          const found = await page.evaluate(() => {
            const roots: (Document | ShadowRoot)[] = [document];
            for (const el of Array.from(document.querySelectorAll('*'))) if ((el as HTMLElement).shadowRoot) roots.push((el as HTMLElement).shadowRoot!);
            return {
              scripts: (window as unknown as { __xss?: number }).__xss ?? 0,
              elements: roots.reduce((n, r) => n + r.querySelectorAll('img[src="x"], b.xssb').length, 0),
            };
          });
          expect(found, `${id} ${mode}`).toEqual({ scripts: 0, elements: 0 });
          await page.close();
        }
      }
    } finally {
      await browser.close();
    }
  });
});
