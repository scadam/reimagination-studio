/** Tests for the film page: the engine patched as expected in every language, scripts set in safely, numbers as each language writes. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOCALES, type Locale } from '../i18n/locales';
import { chromiumPath } from '../production/binaries';
import { scenariosDir } from '../scenarios/catalog';
import { filmBrandOf } from './brand';
import { filmCss, filmDocument, filmEngine, filmSpec, inlineScript, patchEngine } from './page';

const kit = {
  title: 'Response, checked and ready', locale: 'en-GB' as Locale,
  film: { accent: 'teal', kpi: { label: 'On time', from: '80%', to: '95%' } },
  narration: [{ beat: 'today' as const, text: 'Every month the team checks each record by hand.' }],
};
const fonts = [{ family: 'Noto', weight: '400', style: 'normal', url: '/api/film/fonts/NotoSans-Regular.ttf' }];
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const THEME = { accent: '#6D2077', palette: ['#00A0AF', '#E35205', '#1F2A44'] };
/** What the page gives the player and the engine (window.__FILM__). */
const filmData = (html: string) => JSON.parse(/window\.__FILM__=(.*?);<\/script>/s.exec(html)![1]) as { spec: Record<string, unknown>; css: string };

describe('the movie document', () => {
  it('patches the engine in exactly the places it expects, and refuses an engine that changed', () => {
    const engine = readFileSync(scenariosDir('app', 'film-engine.js'), 'utf8');
    const patched = patchEngine(engine);
    expect(patched).toContain('window.BEATS = {');
    expect(patched).toContain('window.TODAY_BEATS = {');
    expect(patched).toContain('${esc(SPEC.endline || \'\')}');
    expect(patched).not.toContain('From the field work of the Cowork');
    expect(patched).toContain('function parseNum(v) { if (SPEC.decimal === \',\'');
    expect(() => patchEngine(engine.replace('window.POSTER_T = tO[0] + 2.4;', ''))).toThrow(/movie engine has changed/);
  });

  it('reads an organisation\'s brand only in a workshop\'s movie: the scenario library\'s movies keep the Microsoft look', () => {
    for (const { code } of LOCALES) expect(filmEngine(code), code).toContain('const P = (SPEC.brand && SPEC.brand.colours) ||');
    expect(filmEngine('en-GB')).toContain('<img class="blogo"');
    expect(patchEngine(readFileSync(scenariosDir('app', 'film-engine.js'), 'utf8'))).not.toContain('SPEC.brand');
  });

  it('builds the engine in every language the Studio speaks', () => {
    for (const { code } of LOCALES) {
      const e = filmEngine(code);
      expect(e, code).toContain('function createFilm(');
      expect(() => new Function(`${e}\nreturn createFilm;`), code).not.toThrow();
    }
    expect(filmEngine('en-GB')).toContain("'WITH COPILOT COWORK'");
    expect(filmEngine('en-GB')).toContain('reviews and corrects the draft');
    expect(filmEngine('en-GB')).not.toContain('Sent to the ${esc(low(s.decider))}');
    expect(filmEngine('de-DE')).not.toContain('<i></i>TODAY</div>');
    expect(filmEngine('de-DE')).not.toContain("'WITH COPILOT COWORK'");
  });

  it('sets its scripts inside the page safely', () => {
    expect(inlineScript('const s = "</script><b>";')).toBe('const s = "<\\/script><b>";');
    expect(() => inlineScript('x = "<!-- y";')).toThrow(/<!--/);
    for (const mode of ['player', 'render'] as const) {
      const html = filmDocument({ mode, kit: { ...kit, narration: [{ beat: 'today', text: 'A line with </script> in it' }] }, customer: 'Fabrikam', sub: 'Fabrikam · Supplier review', fonts });
      expect(html.match(/<script>/g)).toHaveLength(3);
      expect(html.match(/<\/script>/gi)).toHaveLength(3);
      expect(html).toContain('"mode":"' + mode + '"');
    }
  });

  it('writes numbers and lines as the language does', () => {
    expect(filmSpec({ ...kit, locale: 'de-DE' }, 'Fabrikam').decimal).toBe(',');
    expect(filmSpec({ ...kit, locale: 'fr-CA' }, 'Fabrikam').decimal).toBe(',');
    expect(filmSpec({ ...kit, locale: 'ja-JP' }, 'Fabrikam').decimal).toBe('.');
    expect(filmSpec(kit, 'Fabrikam')).toMatchObject({ decimal: '.', endline: expect.stringContaining('Fabrikam'), kpi: kit.film.kpi });
    const ko = filmDocument({ mode: 'player', kit: { ...kit, locale: 'ko-KR' }, customer: 'Fabrikam', sub: 's', fonts });
    expect(ko).toContain('word-break: keep-all');
    expect(filmDocument({ mode: 'player', kit, customer: 'Fabrikam', sub: 's', fonts })).not.toContain('word-break: keep-all');
  });

  it('draws a movie in the organisation\'s brand: their colours, their logo, and their name in their colours', () => {
    const brand = filmBrandOf(THEME, PNG, 'Fabrikam')!;
    const html = filmDocument({ mode: 'render', kit, customer: 'Fabrikam', sub: 'Fabrikam · Supplier review', fonts, brand });
    const [a1, a2] = brand.colours!;
    expect(html).toContain(`.app{--a1:${a1};--a2:${a2}}`);
    const data = filmData(html);
    expect(data.spec.brand).toEqual({ colours: brand.colours, logo: PNG, name: 'Fabrikam', endline: ['Designed for ', 'Fabrikam', ''] });
    // The style keeps its music, backdrop and pace: the brand only adds itself.
    expect({ ...data.spec, brand: undefined }).toEqual({ ...filmSpec(kit, 'Fabrikam'), brand: undefined });
    expect(data.css).toContain('.lock .blogo');
    expect(data.css).toContain('.xr.hd{background:var(--a1)!important}');
    // Without a logo their name stands in, in their colours; the end card's line keeps the language's own order.
    const words = filmData(filmDocument({ mode: 'player', kit: { ...kit, locale: 'ja-JP' }, customer: 'Fabrikam', sub: 's', fonts, brand: filmBrandOf(THEME, undefined, 'Fabrikam') }));
    const named = words.spec.brand as { logo?: string; endline: string[] };
    expect(named.logo).toBeUndefined();
    expect(named.endline[1]).toBe('Fabrikam');
    expect(named.endline.join('')).toBe(words.spec.endline);
    // A logo without colours of their own keeps the style's colours.
    const logo = filmDocument({ mode: 'player', kit, customer: 'Fabrikam', sub: 's', fonts, brand: filmBrandOf(null, PNG, 'Fabrikam') });
    expect(logo).toContain('.app{--a1:#2464B4;--a2:#123D70}');
    expect(filmData(logo).spec.brand).toEqual({ logo: PNG, name: 'Fabrikam' });
    expect(filmData(logo).css).not.toContain('.xr.hd{background:var(--a1)');
  });

  it('draws a legacy unbranded workshop in the field palette without rewriting the source spec', () => {
    const html = filmDocument({ mode: 'player', kit, customer: 'Fabrikam', sub: 's', fonts });
    expect(html).toContain('.app{--a1:#2464B4;--a2:#123D70}');
    const data = filmData(html);
    expect(data.spec).toEqual(filmSpec(kit, 'Fabrikam'));
    expect(data.spec).not.toHaveProperty('brand');
    expect(data.css).toBe(filmCss());
    expect(filmDocument({ mode: 'player', kit, customer: 'Fabrikam', sub: 's', fonts, brand: null })).toBe(html);
  });
});

/** Drawn for real in headless Chromium, so opt-in, as the film's other drawn tests are: STUDIO_FILM_SMOKE=1. */
describe.runIf(process.env.STUDIO_FILM_SMOKE === '1')('the movie drawn in the organisation\'s brand', () => {
  it('draws their colours, their logo in the head and on the end card, and the style\'s colours without a brand', { timeout: 180_000 }, async () => {
    const { chromium } = await import('playwright-core');
    const films = JSON.parse(readFileSync(scenariosDir('films.json'), 'utf8')) as Record<string, { spec: Record<string, unknown> }>;
    const film = { ...Object.values(films)[0].spec, accent: 'teal' };
    const browser = await chromium.launch({ executablePath: chromiumPath() ?? undefined });
    try {
      const drawn = async (brand: ReturnType<typeof filmBrandOf>) => {
        const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
        await page.setContent(filmDocument({ mode: 'render', kit: { ...kit, film }, customer: 'Fabrikam', sub: 'Fabrikam · Supplier review', fonts: [], brand }), { waitUntil: 'load' });
        const seen = await page.evaluate(async () => {
          const f = (window as unknown as { __film: { ready: Promise<{ duration: number }>; renderAt: (s: number) => void } }).__film;
          f.renderAt((await f.ready).duration - 1.5);
          const shadow = document.querySelector('.host')!.shadowRoot!;
          const root = shadow.getElementById('root')!;
          const end = shadow.querySelector<HTMLImageElement>('img.blogo');
          const head = document.querySelector<HTMLImageElement>('.brandmark img');
          return {
            a1: root.style.getPropertyValue('--a1'), tint: root.style.getPropertyValue('--tint'), end: end?.naturalWidth ?? 0, head: head?.naturalWidth ?? 0,
            word: document.querySelector('.brandmark .word')?.textContent ?? null, name: shadow.querySelector('.lock .bname')?.textContent ?? null,
            room: document.querySelector<HTMLElement>('.frame .head')!.style.paddingInlineEnd,
          };
        });
        await page.close();
        return seen;
      };
      const brand = filmBrandOf(THEME, PNG, 'Fabrikam')!;
      expect(await drawn(brand)).toEqual({ a1: brand.colours![0], tint: brand.colours![2], end: 1, head: 1, word: null, name: 'Fabrikam', room: expect.stringMatching(/^\d+px$/) });
      expect(await drawn(filmBrandOf(THEME, undefined, 'Fabrikam'))).toMatchObject({ a1: brand.colours![0], end: 0, head: 0, word: 'Fabrikam', name: 'Fabrikam' });
      expect(await drawn(null)).toEqual({ a1: '#2464B4', tint: '#DDEFFB', end: 0, head: 0, word: null, name: null, room: '' });
    } finally {
      await browser.close();
    }
  });
});
