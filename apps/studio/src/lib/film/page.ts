import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { tFor } from '../i18n/catalogs';
import { localeInfo, type Locale } from '../i18n/locales';
import type { DemoKit } from '../model';
import { fontDir } from '../production/config';
import { FONT_FACES, scenariosDir } from '../scenarios/catalog';
import { repoPath } from '../env';
import type { FilmBrand } from './brand';
import { localiseEngine } from './localise';

/**
 * The film document: one HTML page that draws a workshop's concept film with the film engine, its narration beside it and (in the tab)
 * its controls. The Demo tab shows it in a frame; the server opens the same page to draw the MP4 for the deck, frame by frame.
 */

const FIELD = ['#2464B4', '#123D70', '#DDEFFB'] as const;

/**
 * What the Studio changes in the engine before a workshop's film: it reports when each scene of the task starts (for the narration),
 * and its end card names the organisation rather than the scenarios the library's films came from. Each change must find its place once.
 */
const PATCHES: [string, string][] = [
  ['window.POSTER_T = tO[0] + 2.4;', 'window.POSTER_T = tO[0] + 2.4; window.BEATS = { type: tType, sent: tSw, run: tRun, done: tDone, open1: tO[0], open2: tO[1], decide: tDec, end: tEnd };'],
  ['const tp = bt[3] + BD + 0.25;', 'const tp = bt[3] + BD + 0.25; window.TODAY_BEATS = { steps: bt, pain: tp };'],
  ['<small>From the Copilot Cowork scenarios</small>', '<small>${esc(SPEC.endline || \'\')}</small>'],
  // The result counts up from 0 by reading its figure as English. Where a language writes 3,5 or 12.500, it shows the figure as written instead.
  ['function parseNum(v) {', 'function parseNum(v) { if (SPEC.decimal === \',\' && /\\d[.,]\\d/.test(String(v))) return null;'],
];

/**
 * What the Studio adds to the engine for a workshop's film only: the organisation's brand (the spec's `brand`, see filmSpec) in place of the
 * Studio's default and on the end card their name and logo. The shared library engine is left alone.
 */
const BRAND_PATCHES: [string, string][] = [
  ['const P = PAL[SPEC.accent] || PAL.violet;', `const P = (SPEC.brand && SPEC.brand.colours) || ${JSON.stringify(FIELD)};`],
  ["bg.style.background = g + ', #F7F6F3';", "bg.style.background = 'linear-gradient(' + t + ', #fff 75%)';"],
  ['Copilot Cowork<small>${esc(SPEC.endline || \'\')}</small>`',
    'Copilot Cowork<small>${SPEC.brand && SPEC.brand.endline ? esc(SPEC.brand.endline[0]) + \'<b class="bname">\' + esc(SPEC.brand.endline[1]) + \'</b>\' + esc(SPEC.brand.endline[2]) : esc(SPEC.endline || \'\')}</small>'
    + '${SPEC.brand && SPEC.brand.logo ? \'<img class="blogo" alt="" src="\' + esc(SPEC.brand.logo).replace(/"/g, \'&quot;\') + \'">\' : \'\'}`'],
];

/** The engine with changes made, each refused unless it fits exactly once. */
function patched(source: string, patches: [string, string][]): string {
  let out = source;
  for (const [find, replace] of patches) {
    const count = out.split(find).length - 1;
    if (count !== 1) throw new Error(`The movie engine has changed: "${find.slice(0, 50)}" is found ${count} times, not once.`);
    out = out.replace(find, () => replace);
  }
  return out;
}

/** Apply the Studio's movie engine changes only when each fits exactly once. */
export const patchEngine = (source: string): string => patched(source, PATCHES);

const read = (file: string) => readFileSync(file, 'utf8');
const engines = new Map<Locale, string>();
/** The engine for a workshop's film in one language, patched (with the organisation's brand, when the spec has one) and localised (kept once made). */
export function filmEngine(locale: Locale): string {
  let e = engines.get(locale);
  if (!e) {
    const t = tFor(locale);
    e = localiseEngine(patched(patchEngine(read(scenariosDir('app', 'film-engine.js'))), BRAND_PATCHES), locale, {
      readyToSend: t('pack.draft'), send: t('tools.purpose.review'), sentTo: t('pack.optionPeopleB', { role: '{decider}' }),
    });
    engines.set(locale, e);
  }
  return e;
}
/** Keep the upstream engine intact. Only the Studio's workshop frame gets these overrides. */
export const filmCss = () => read(scenariosDir('app', 'film.css')) + `
:host,#root {background:#fff;color:#0F1725}
.kfrom {color:#41556F}
.hero,.pst.on,.capp i {background:var(--a1)}
.grad {background:none;color:var(--a1)}`;

/**
 * Hebrew and Arabic read right to left. The frame keeps its layout: the window, the panes, the rows of the app and every animation stay
 * where they are. The film's words read from the right: each block of text runs right to left, a paragraph starts on the right, and a row
 * of an icon and its words (a chip, a button) keeps its order (row-reverse undoes the turn that right to left gives a row). What reads as
 * one piece (a caption, the approval card, the Word page) is set right to left whole; a counter (2 / 6) stays as it is. The motifs'
 * labels take their direction from their own first letter.
 */
const RTL_CSS = `
.a1title,.a1persona,.a1step span,.painfig,.painlab,.painline,.greet,.ptext,.navlab,.navitem span,.brand,.tryhead b,.tryhead span,.tcard span,
.ububble,.para,.readlab,.ptxt,.ocard .nm,.ocard .ty,.composer,.ainote,.step span,.out .nm,.out .up,.ph1 .fn,.obtn,.fb2,.xc,th,td,
.s1lab,.s1t,.s1s,.s2lab,.s2t,.sno,.kpi b,.kpi span,.hl1,.ht,.hs,.hsec,.pst .pl,.klab,.kfrom,.kto,.ktag,.kline,.pill,.lock small{direction:rtl}
.rib,.tabs,.chip,.convhead,.navitem,.today,.rchip,.wsh span,.wsl,.goal span,.btn,.auto{direction:rtl;flex-direction:row-reverse}
.capp{direction:rtl;padding:0 14px 0 36px}
.appr,.page{direction:rtl;text-align:start}.page th{text-align:start}.appr .sent{left:auto;right:0}
.composer .crow,.cnt{direction:ltr}
.ububble,.para,.ptext,.composer,.tcard span,.pst .pl{text-align:start}
.caret{margin-left:0;margin-right:5px}.ptext .caret{margin-right:1px}
.kunit{margin-left:0;margin-right:26px}
.motif *{unicode-bidi:plaintext}`;
/**
 * What each language adds to the engine's style sheet. Korean breaks lines between words, not inside them (the engine's own CSS breaks
 * anywhere, which suits English and CJK ideographs). Arabic letters join, so Arabic is never spaced out.
 */
const FILM_LOCALE_CSS: Partial<Record<Locale, string>> = {
  'ko-KR': '\n#root, #root * { word-break: keep-all; }',
  'he-IL': RTL_CSS,
  'ar-AE': `${RTL_CSS}\n#root, #root * { letter-spacing: 0; }`,
};
const filmAsset = (name: string) => read(repoPath('config', 'film', name));

/** One of the film's font faces, and the file it is read from. */
export type FilmFont = { family: string; weight: string; style: string; file: string };
/**
 * The six faces the engine sets its text in. The library's own files are cut down to the characters its English films use; the Studio's
 * server has the full Rubik and Noto fonts, which every language needs, and uses those wherever it has them.
 */
export function filmFonts(): FilmFont[] {
  const full = fontDir();
  return FONT_FACES.map((f) => {
    const own = full ? path.join(full, f.file) : '';
    return { family: f.family, weight: f.weight, style: f.style, file: own && existsSync(own) ? own : scenariosDir('media', 'fonts', f.file) };
  });
}

/** A face for the letters of one script, from the fonts installed where the film is drawn: its local names, in order, and the letters. */
export type ScriptFont = { family: string; weight: string; style: string; local: string[]; range: string };
type ScriptFaces = { range: string; sans: [regular: string[], bold: string[]]; serif: [regular: string[], bold: string[]] };
const HEBREW_SANS: [string[], string[]] = [
  ['Noto Sans Hebrew', 'Noto Sans Hebrew Regular', 'NotoSansHebrew-Regular', 'Segoe UI', 'SegoeUI', 'Arial Hebrew', 'ArialHebrew', 'Arial', 'ArialMT'],
  ['Noto Sans Hebrew Bold', 'NotoSansHebrew-Bold', 'Segoe UI Bold', 'SegoeUI-Bold', 'Arial Hebrew Bold', 'ArialHebrew-Bold', 'Arial Bold', 'Arial-BoldMT'],
];
const ARABIC_SANS: [string[], string[]] = [
  ['Noto Sans Arabic', 'Noto Sans Arabic Regular', 'NotoSansArabic-Regular', 'Segoe UI', 'SegoeUI', 'Tahoma', 'Geeza Pro', 'GeezaPro'],
  ['Noto Sans Arabic Bold', 'NotoSansArabic-Bold', 'Segoe UI Bold', 'SegoeUI-Bold', 'Tahoma Bold', 'Tahoma-Bold', 'Geeza Pro Bold', 'GeezaPro-Bold'],
];
/**
 * Hebrew and Arabic letters, which Noto Sans and Noto Serif do not have (Rubik has Hebrew but not Arabic): Noto Sans Hebrew or Arabic (and
 * Noto Serif Hebrew or Noto Naskh Arabic for the serif) where they are installed, as on the Studio's server, else the device's own.
 */
const SCRIPTS: Partial<Record<Locale, ScriptFaces>> = {
  'he-IL': {
    range: 'U+0590-05FF, U+FB1D-FB4F', sans: HEBREW_SANS,
    serif: [['Noto Serif Hebrew', 'Noto Serif Hebrew Regular', 'NotoSerifHebrew-Regular', ...HEBREW_SANS[0]], ['Noto Serif Hebrew Bold', 'NotoSerifHebrew-Bold', ...HEBREW_SANS[1]]],
  },
  'ar-AE': {
    range: 'U+0600-06FF, U+0750-077F, U+0870-08FF, U+FB50-FDFF, U+FE70-FEFF', sans: ARABIC_SANS,
    serif: [['Noto Naskh Arabic', 'Noto Naskh Arabic Regular', 'NotoNaskhArabic-Regular', ...ARABIC_SANS[0]], ['Noto Naskh Arabic Bold', 'NotoNaskhArabic-Bold', ...ARABIC_SANS[1]]],
  },
};
/** The faces for a language's own letters, under the film's family names, for the letters its faces lack; none for a language they cover. */
export function scriptFonts(locale: Locale): ScriptFont[] {
  const s = SCRIPTS[locale];
  if (!s) return [];
  return FONT_FACES.map((f) => {
    const [regular, bold] = f.family === 'NotoSerif' ? s.serif : s.sans;
    return { family: f.family, weight: f.weight, style: f.style, local: f.weight === '700' ? bold : regular, range: s.range };
  });
}

/** The words the player shows around the film, in the film's language. */
export function filmStrings(locale: Locale) {
  const t = tFor(locale);
  return {
    narration: t('film.narration'), today: t('film.today'), cowork: t('film.cowork'), result: t('film.result'), play: t('film.play'), pause: t('film.pause'),
    mute: t('film.mute'), unmute: t('film.unmute'), full: t('film.full'), exitFull: t('film.exitFull'), seek: t('film.seek'), failed: t('film.failed'), noSound: t('film.noSound'),
  };
}

/** Languages that write a decimal comma (3,5) and group thousands with a point or a space. */
const DECIMAL_COMMA = new Set<Locale>(['de-DE', 'es-ES', 'fr-CA', 'fr-FR', 'it-IT', 'nl-NL']);
/** Where the organisation's name goes in the end card's line, to find the words around it. */
const NAME_SLOT = '\uE000';

/**
 * The spec the engine reads: the design's, with the end card's line and how the language writes numbers; for an organisation with a brand, the
 * brand as the engine and the player draw it (its colours, its logo, the name, and the end card's line around the name to set it in their
 * colours). The brand is added here, when the page is built: the design never keeps it.
 */
export function filmSpec(kit: Pick<DemoKit, 'film' | 'locale'>, customer: string, brand?: FilmBrand | null): Record<string, unknown> {
  const t = tFor(kit.locale);
  const spec: Record<string, unknown> = { ...kit.film, endline: t('film.endline', { customer }), decimal: DECIMAL_COMMA.has(kit.locale) ? ',' : '.' };
  if (!brand) return spec;
  const around = t('film.endline', { customer: NAME_SLOT }).split(NAME_SLOT);
  spec.brand = {
    ...(brand.colours ? { colours: brand.colours } : {}), ...(brand.logo ? { logo: brand.logo } : {}), name: brand.name,
    ...(brand.colours && around.length === 2 ? { endline: [around[0], customer, around[1]] } : {}),
  };
  return spec;
}

/**
 * What a film in the organisation's brand adds to the engine's style sheet: the end card's name in their colours and their logo under it.
 * With their colours, the documents the film opens wear them too, as the documents their skills make do.
 */
const BRAND_CSS = `
.lock small .bname{font-weight:700;color:var(--a1)}
.lock .blogo{display:block;margin-top:56px;max-width:600px;max-height:128px;object-fit:contain}`;
const BRAND_COLOUR_CSS = `
.dtitle,.dh{color:var(--a1)}
table.dt th{background:var(--a1);border-color:var(--a1)}
table.dt td{border-color:color-mix(in srgb,var(--a1) 30%,#fff)}
table.dt td:first-child,.dsum{background:var(--tint)}
.dsum .bar{background:color-mix(in srgb,var(--a1) 16%,#fff)}
.xr.hd{background:var(--a1)!important}`;

const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
/**
 * Script text set inside a <script> element: a "</script" in it would end the element early. Inside a string, a template or a regular
 * expression "<\/script" means the same, so it is written that way; a "<!--" (which changes how the page is parsed) must not be there.
 */
export function inlineScript(source: string): string {
  if (source.includes('<!--')) throw new Error('A script for the movie contains "<!--", which cannot be set inside a page.');
  return source.replace(/<\/(script)/gi, '<\\/$1');
}
const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** What a film page is made from: player (the tab) or render (the server), the design, the organisation, and where its media are read. */
export type FilmDocument = {
  mode: 'player' | 'render';
  kit: Pick<DemoKit, 'film' | 'narration' | 'locale' | 'title'>;
  customer: string;
  /** Shown above the film in full screen and in the MP4: the organisation and process. */
  sub: string;
  /** Where the player reads the sound track and the poster (absolute URLs in the tab; none on the server). */
  sound?: string;
  poster?: string;
  /** Font URLs: same-origin routes in the tab, data URLs on the server. */
  fonts: { family: string; weight: string; style: string; url: string }[];
  seconds?: number;
  /** The organisation's brand (lib/film/brand.ts), when they have one: their colours and logo in place of the style's colours. */
  brand?: FilmBrand | null;
};

/** The whole document, self-contained apart from the sound, the poster and the fonts it is given. */
export function filmDocument(d: FilmDocument): string {
  const spec = filmSpec(d.kit, d.customer, d.brand);
  const [a1, a2] = d.brand?.colours ?? FIELD;
  const script = scriptFonts(d.kit.locale);
  const brandCss = d.brand ? BRAND_CSS + (d.brand.colours ? BRAND_COLOUR_CSS : '') : '';
  const data = {
    mode: d.mode, spec, narration: d.kit.narration, strings: filmStrings(d.kit.locale), title: d.kit.title, sub: d.sub,
    css: filmCss() + (FILM_LOCALE_CSS[d.kit.locale] ?? '') + brandCss, fonts: d.fonts, ...(script.length ? { scriptFonts: script } : {}),
    ...(d.sound ? { sound: d.sound } : {}), ...(d.poster ? { poster: d.poster } : {}), ...(d.seconds ? { seconds: d.seconds } : {}),
  };
  return `<!doctype html><html lang="${attr(localeInfo(d.kit.locale).code)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${attr(d.kit.title)}</title><style>${filmAsset('player.css')}</style><style>.app{--a1:${a1};--a2:${a2}}</style></head><body>
<script>window.__FILM__=${json(data)};</script>
<script>${inlineScript(filmEngine(d.kit.locale))}
window.createFilm = createFilm;</script>
<script>${inlineScript(filmAsset('player.js'))}</script>
</body></html>`;
}
