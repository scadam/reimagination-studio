import { createHash } from 'node:crypto';
import { luminance, workshopBrand, type CustomerBrand } from '../brand';
import { keys } from '../data';
import type { User } from '../identity/session';
import { readDemoServer } from '../mcp/servers';
import type { SkillFile, Workshop } from '../model';
import { shared } from '../shared';
import { getJson, store } from '../store';

/*
 * The organisation's brand in a workshop's film: their colours (the theme of their own Office files in the evidence, lib/brand.ts) in place of
 * the style's accent colours, and their logo where the Studio holds one, else their name set in their colours. It is applied when the film
 * page is built (lib/film/page.ts), never kept in the design; its key goes with the film's media, so that a film is drawn again, once, when
 * its organisation's brand changes. The style keeps its music, backdrop and pace. An organisation with no brand gets the film as it always was, and
 * the scenario library's films never have one.
 */

/** The organisation's brand as a film draws it. */
export type FilmBrand = {
  /**
   * The engine's three accents: the strong colour (fills behind white text, and words on the light backdrop), the gradients' second
   * colour, and the light tint of the backdrop and the figures' cards.
   */
  colours?: [string, string, string];
  /** The organisation's logo, as a data URL (PNG, JPEG, WebP, GIF or SVG). */
  logo?: string;
  /** The organisation's name, set in their colours where there is no logo. */
  name: string;
  /** A short fingerprint of how the brand is drawn: kept with the film's media (FilmMedia.brand). */
  key: string;
};

/** Raised when the way a brand is drawn changes, so films drawn in a brand are drawn again (1: the colours, the logo or the name). */
const BRAND_VERSION = 1;
/** Words on a fill of this luminance or darker read at 5:1 in white, and the colour reads as words on the backdrop and on its tint. */
const STRONG = 0.16;
/** The gradients' second colour is no lighter than this, so that white words still read on it (3:1). */
const SECOND = 0.3;
/** Hues at most this far apart make a gradient that stays in one family of colour, as the styles' own pairs do. */
const NEAR = 60;

type Rgb = [number, number, number];
const rgbOf = (c: string): Rgb => [0, 2, 4].map((i) => parseInt(c.replace('#', '').slice(i, i + 2), 16)) as Rgb;
const hexOf = (c: number[]) => `#${c.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
const lum = (c: string) => luminance(c.replace('#', ''));
/** A colour `t` of the way to another. */
const mix = (a: string, b: string, t: number) => { const x = rgbOf(a), y = rgbOf(b); return hexOf(x.map((v, i) => v + (y[i] - v) * t)); };
/** The colour darkened (mixed with black, a little at a time) until it is no lighter than `max`: its hue kept, its words readable. */
function deepen(c: string, max: number): string {
  for (let t = 0; t <= 1; t += 0.04) {
    const d = mix(c, '#000000', t);
    if (lum(d) <= max) return d;
  }
  return '#000000';
}
/** A colour's hue (degrees), saturation and lightness. */
function hsl(c: string): [number, number, number] {
  const [r, g, b] = rgbOf(c).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
function fromHsl(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return hexOf([r, g, b].map((v) => (v + m) * 255));
}
const hueGap = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/**
 * The film's three accents in the organisation's colours. The strong colour is their accent (the darker brand colour lib/brand.ts picks for
 * fills behind white words), darkened only as far as white words and the backdrop need. The second is the brand colour nearest it in hue,
 * so the gradients stay in their family (else a lighter shade of the first), no lighter than white words need. The tint is the accent's
 * hue at the lightness of the styles' own tints.
 */
export function brandColours(brand: Pick<CustomerBrand, 'accent' | 'palette'>): [string, string, string] {
  const accent = `#${brand.accent.replace('#', '').toUpperCase()}`;
  const a1 = deepen(accent, STRONG);
  const [h, s] = hsl(accent);
  const near = brand.palette.map((c) => `#${c.replace('#', '').toUpperCase()}`)
    .map((c) => ({ c, gap: hueGap(hsl(c)[0], h), s: hsl(c)[1] }))
    .filter((x) => x.gap <= NEAR && x.s > 0.25)
    .sort((x, y) => x.gap - y.gap)[0];
  const a2 = deepen(near ? near.c : mix(a1, '#FFFFFF', 0.35), SECOND);
  return [a1, a2, fromHsl(h, Math.min(s, 0.9), 0.95)];
}

/** What a logo may be: a picture as a base64 data URL, of at most 400,000 characters (as the demo servers' views take one). */
const PICTURE = /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/;
const MAX_LOGO = 400_000;
const usable = (logo: unknown): logo is string => typeof logo === 'string' && logo.length <= MAX_LOGO && PICTURE.test(logo);
const sha = (s: string) => createHash('sha256').update(s).digest('base64url');

/** The brand a film is drawn in from the organisation's theme colours and logo (either may be missing); none when there is neither. */
export function filmBrandOf(theme: Pick<CustomerBrand, 'accent' | 'palette'> | null | undefined, logo: string | null | undefined, name: string): FilmBrand | null {
  const colours = theme ? brandColours(theme) : undefined;
  const mark = usable(logo) ? logo : undefined;
  if (!colours && !mark) return null;
  // What is drawn: the colours, the logo, and the name only where it stands in for a logo.
  const drawn = [`b${BRAND_VERSION}`, ...(colours ?? []), mark ? sha(mark) : '', colours && !mark ? name : ''].join('|');
  return { ...(colours ? { colours } : {}), ...(mark ? { logo: mark } : {}), name, key: sha(drawn).slice(0, 12) };
}

// ---------------------------------------------------------------------------------------------------------------
// Where the Studio holds the organisation's brand

/** A file named as a logo, and one named for Microsoft (never the organisation's). */
const LOGO_NAME = /logo|wordmark|brand[\s_-]?mark/i;
const MICROSOFT = /(^|[^a-z])(microsoft|msft|copilot|cowork|azure)([^a-z]|$)/i;
const theirLogo = (name: string) => LOGO_NAME.test(name) && !MICROSOFT.test(name);
/** Whether an evidence file may change the organisation's brand: an Office file (its theme), or a picture named as a logo. */
export const mayCarryBrand = (name: string, type = '') => /\.(pptx|docx|xlsx)$/i.test(name) || (/^image\//.test(type) && theirLogo(name));

/** What was read once for a workshop (its theme colours, a skill version's logo, an evidence file's logo), kept while it is unchanged. */
const memo = shared('film-brand', () => new Map<string, unknown>());
async function remember<T>(key: string, make: () => Promise<T>): Promise<T> {
  if (memo.has(key)) return memo.get(key) as T;
  const value = await make();
  if (memo.size >= 1000) memo.delete(memo.keys().next().value!);
  memo.set(key, value);
  return value;
}

/** A logo among a skill's files: a picture named as one (an SVG is kept as text, and made a picture here). */
export function skillLogo(files: SkillFile[]): string | undefined {
  for (const f of files) {
    const name = f.path.split('/').pop() ?? '';
    if (!theirLogo(name)) continue;
    const url = /\.svg$/i.test(name) && !f.body.startsWith('data:') ? `data:image/svg+xml;base64,${Buffer.from(f.body, 'utf8').toString('base64')}` : f.body;
    if (usable(url)) return url;
  }
  return undefined;
}

/**
 * The organisation's logo where the Studio holds one: uploaded for the demo servers' views (the Tools tab's "Add logo", which says it is the
 * organisation's), added to one of the skills (the newest first), or put in the evidence as a picture named as a logo.
 */
export async function customerLogo(user: User, w: Pick<Workshop, 'id' | 'servers' | 'skills' | 'evidence'>): Promise<string | undefined> {
  for (const s of w.servers) {
    if (s.kind !== 'demo' || !s.token) continue;
    const logo = (await readDemoServer(s.token).catch(() => null))?.brand?.logo;
    if (usable(logo)) return logo;
  }
  for (const k of [...w.skills].sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')))) {
    const logo = await remember(`skill:${user.partition}:${w.id}:${k.id}:${k.version}`, async () => {
      const version = await getJson<{ files?: SkillFile[] }>(keys.skillVersion(user, w.id, k.id, k.version)).catch(() => null);
      return skillLogo(version?.files ?? []) ?? null;
    });
    if (logo) return logo;
  }
  const pictures = w.evidence.filter((e) => /^image\/(png|jpeg|webp|gif)$/.test(e.type) && theirLogo(e.name) && e.size <= (MAX_LOGO * 3) / 4)
    .sort((a, b) => String(b.uploadedAt ?? '').localeCompare(String(a.uploadedAt ?? '')));
  for (const e of pictures) {
    const logo = await remember(`evidence:${user.partition}:${w.id}:${e.id}`, async () => {
      const bytes = await store().getBytes(keys.evidence(user, w.id, e.id, 'original')).catch(() => null);
      return bytes?.length ? `data:${e.type};base64,${bytes.toString('base64')}` : null;
    });
    if (usable(logo)) return logo;
  }
  return undefined;
}

/**
 * The organisation's brand for a workshop's film, or null when they have neither colours of their own in the evidence nor a logo the Studio
 * holds. The theme is read once for each state of the evidence, so building the film page again reads no Office file again.
 */
export async function filmBrand(user: User, w: Pick<Workshop, 'id' | 'evidence' | 'servers' | 'skills'>, name: string): Promise<FilmBrand | null> {
  const files = sha(w.evidence.map((e) => `${e.id}@${e.uploadedAt ?? ''}`).join(','));
  const [theme, logo] = await Promise.all([
    remember(`theme:${user.partition}:${w.id}:${files}`, () => workshopBrand(user, w)),
    customerLogo(user, w),
  ]);
  return filmBrandOf(theme, logo, name);
}
