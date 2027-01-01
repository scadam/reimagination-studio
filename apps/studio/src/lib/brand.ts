import { keys } from './data';
import { openZip } from './extract';
import type { User } from './identity/session';
import type { Workshop } from './model';
import { store } from './store';

/**
 * The organisation's brand colours for what the Studio makes them (a forged skill's workbook, deck and page): the theme of the organisation's
 * own Office files in the evidence, where one is their own. Office's default themes and Microsoft's brand are not an organisation's.
 */
export type CustomerBrand = { accent: string; palette: string[]; from: string };

/** Accent colours of the themes Office ships (2007 to 2023) and of Microsoft's own brand. */
const NOT_THEIRS = new Set([
  '4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47', '4F81BD', 'C0504D', '9BBB59', '8064A2', '4BACC6', 'F79646',
  '156082', 'E97132', '196B24', '0F9ED5', 'A02B93', '4EA72E', '0E2841', 'E8E8E8', '1F497D', 'EEECE1', '44546A', 'E7E6E6',
  '0078D4', '50E6FF', '243A5E', '0063B1', '00BCF2', 'FFB900', 'D83B01', '107C10', '737373', '008272', '5C2D91', 'B4009E',
]);
const OFFICE = /\.(pptx|docx|xlsx)$/i;
const THEME = /^(ppt|word|xl)\/theme\/theme\d*\.xml$/;
const MICROSOFT = /\bmicrosoft\b|\bmsft\b|\bcopilot\b|\bcowork\b|\bazure\b/i;

const hex = (s: string) => s.toUpperCase();
/** The relative luminance of a colour written as six hex digits (0 for black, 1 for white). */
export function luminance(h: string): number {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const saturation = (h: string) => {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  return max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
};

/** The colours of an Office theme (dk2 and accent1 to accent6), or null when it is Office's or Microsoft's own. */
export function themeColours(xml: string): string[] | null {
  const scheme = /<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/.exec(xml)?.[0];
  if (!scheme) return null;
  const slot = (name: string) => new RegExp(`<a:${name}>\\s*<a:(?:srgbClr val|sysClr[^>]*lastClr)="([0-9A-Fa-f]{6})"`).exec(scheme)?.[1];
  const accents = ['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'].map(slot).filter((c): c is string => Boolean(c)).map(hex);
  if (accents.length < 3) return null;
  // A theme that keeps most of Office's or Microsoft's accents is not the organisation's own.
  if (accents.filter((c) => NOT_THEIRS.has(c)).length >= 2) return null;
  const dk2 = slot('dk2');
  const colours = [...accents, ...(dk2 ? [hex(dk2)] : [])].filter((c, i, all) => all.indexOf(c) === i);
  // Brand colours are colours: greys, near-white and near-black are left out.
  const usable = colours.filter((c) => saturation(c) > 0.25 && luminance(c) > 0.02 && luminance(c) < 0.8);
  return usable.length ? usable : null;
}

/** The brand in one Office file's theme, or null. */
export async function brandOfFile(bytes: Buffer): Promise<string[] | null> {
  const zip = await openZip(bytes).catch(() => null);
  if (!zip) return null;
  const theme = Object.keys(zip.files).filter((n) => THEME.test(n)).sort()[0];
  if (!theme) return null;
  return themeColours(await zip.file(theme)!.async('string'));
}

/**
 * The organisation's brand from the workshop's evidence: the newest of their Office files whose theme is their own (at most six are opened).
 * Files that are plainly Microsoft's (a Microsoft or Copilot pre-read) are passed over.
 */
export async function workshopBrand(user: User, workshop: Pick<Workshop, 'id' | 'evidence'>): Promise<CustomerBrand | null> {
  const files = workshop.evidence
    .filter((e) => OFFICE.test(e.name) && !MICROSOFT.test(e.name))
    .sort((a, b) => String(b.uploadedAt ?? '').localeCompare(String(a.uploadedAt ?? '')))
    .slice(0, 6);
  for (const e of files) {
    const bytes = await store().getBytes(keys.evidence(user, workshop.id, e.id, 'original')).catch(() => null);
    const colours = bytes ? await brandOfFile(bytes).catch(() => null) : null;
    if (colours?.length) {
      // The accent carries white titles: the darkest strong colour leads unless the first accent is dark enough.
      const first = colours[0];
      const accent = luminance(first) < 0.3 ? first : [...colours].sort((a, b) => luminance(a) - luminance(b))[0];
      return { accent: `#${accent}`, palette: colours.filter((c) => c !== accent).slice(0, 5).map((c) => `#${c}`), from: e.name };
    }
  }
  return null;
}
