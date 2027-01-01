import { tFor } from '@/lib/i18n/catalogs';
import { DEFAULT_LOCALE, isLocale, isRtl, type Locale } from '@/lib/i18n/locales';
import type { Workshop } from '@/lib/model';
import type { PackData } from '@/lib/pack/types';
import type { CustomerJourney } from '@/lib/position/journey';
import type { Persona } from '@/lib/position/format';
import { withoutContacts } from '@/lib/export/contacts';
import type { ContactsRemoved } from './contacts-note';
import { rewriteDeckWords, rightToLeftDeck, withoutNotes } from './package';
import { nodeRaster } from './raster-node';
import { buildDeck, DECK_STYLES, DECK_VARIANTS, FILM_STYLES, INTERNAL_STYLES, MODEL_FREE_STYLES, PACK_STYLES, type DeckMedia, type DeckStyle, type DeckVariant, type ImageSlot, type MediaClip, type ServerDetail } from './slides';

// The deck on the server, as bytes: the same slides the Export menu draws in the browser (slides.ts), drawn with sharp
// instead of a canvas. This is the file for code that runs on the server; the browser imports slides.ts.

export type { DeckMedia, DeckStyle, DeckVariant, ImageSlot, MediaClip, ServerDetail };
export { FILM_STYLES, INTERNAL_STYLES, MODEL_FREE_STYLES, PACK_STYLES };
export { deckMetaText, deckText, placeDeckImage, tagDeck } from './package';

/** What the server draws a deck from: the workshop, its demo servers' details, language, style and variant, and what some styles need. */
export type RenderInput = {
  workshop: Workshop; details: Map<string, ServerDetail>; locale: Locale;
  style: DeckStyle; variant: DeckVariant;
  /** Who will see it, e.g. "organisation business sponsor"; it is written in the speaker notes of the cover. */
  audience?: string;
  /** Shown instead of the workshop's organisation, on the cover and in the footer of every slide. */
  displayCustomer?: string;
  /** Whether the cover and the next steps carry a placeholder for a picture. Default true. */
  imageSlots?: boolean;
  /** The concept film, embedded on the video slide of an internal deck (a deck for the organisation has no video slide). */
  media?: DeckMedia;
  /** The workshop pack's data (lib/pack packData), which the discovery, build, pilot, readout and account_plan styles need. */
  pack?: PackData;
  /** The organisation's journey in the Studio, which the account briefing shows. */
  journey?: CustomerJourney;
  /** The personas for new cohorts, which the account briefing shows. */
  personas?: Persona[];
};

const oneLine = (s: string | undefined, max: number) => s?.replace(/\s+/g, ' ').trim().slice(0, max) || undefined;

export type { ContactsRemoved };
/** The deck as .pptx bytes, its picture placeholders and slide count, and the contact details taken out of a deck for the organisation. */
export type RenderedDeck = { bytes: Buffer; slots: ImageSlot[]; slideCount: number; contactsRemoved?: ContactsRemoved };

/** The deck as a .pptx, and the placeholders in it that a picture can replace. */
export async function renderDeckBuffer(input: RenderInput): Promise<RenderedDeck> {
  if (!DECK_STYLES.includes(input.style)) throw new Error(`Unknown deck style: ${String(input.style)}.`);
  if (!DECK_VARIANTS.includes(input.variant)) throw new Error(`Unknown deck variant: ${String(input.variant)}.`);
  const locale = isLocale(input.locale) ? input.locale : DEFAULT_LOCALE;
  const customer = oneLine(input.displayCustomer, 120);
  const workshop = customer ? { ...input.workshop, context: { ...input.workshop.context, customer } } : input.workshop;
  const built = await buildDeck({
    workshop, details: input.details ?? new Map(), i18n: { t: tFor(locale), locale }, style: input.style, variant: input.variant,
    audience: oneLine(input.audience, 200), imageSlots: input.imageSlots, media: input.media, pack: input.pack, journey: input.journey, personas: input.personas,
  }, nodeRaster());
  const written = await built.pptx.write({ outputType: 'nodebuffer', compression: true });
  const drawn = Buffer.isBuffer(written) ? written : Buffer.from(written as Uint8Array);
  // A Hebrew or Arabic deck reads from the right: every paragraph is turned in one pass over the package.
  const bytes = isRtl(locale) ? await rightToLeftDeck(drawn, { arabic: locale.startsWith('ar') }) : drawn;
  // PowerPoint makes a notes part for every slide; a deck for the organisation has none (the account team's own styles are never one).
  const forCustomer = input.variant === 'customer' && !INTERNAL_STYLES.includes(input.style);
  if (!forCustomer) return { bytes, slots: built.slots, slideCount: built.slideCount };
  // Nor any contact details: an email address or telephone number in the words the Studio wrote (a demo prompt, a quote, the story) is
  // replaced by what it is, rather than refusing a deck the person cannot fix by hand. The account's identifiers are still refused (packs.ts).
  const t = tFor(locale);
  const say = { email: t('deck.contactEmail'), phone: t('deck.contactPhone') };
  const removed = { emails: 0, phones: 0 };
  const clean = await rewriteDeckWords(await withoutNotes(bytes), (text) => {
    const r = withoutContacts(text, say);
    removed.emails += r.removed.email;
    removed.phones += r.removed.phone;
    return r.text;
  });
  return {
    bytes: clean.bytes, slots: built.slots, slideCount: built.slideCount,
    ...(removed.emails || removed.phones ? { contactsRemoved: { ...removed, slides: clean.slides } } : {}),
  };
}
