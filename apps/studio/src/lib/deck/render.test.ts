import JSZip from 'jszip';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FOUND } from '../export/scenario';
import { compactMoney, compute, normaliseCase } from '@/lib/case';
import { tFor } from '@/lib/i18n/catalogs';
import type { Case } from '@/lib/model';
import { emWidth } from './measure';
import { adventureStory, adventureWorks } from './workshop.fixture';
import { deckText, renderDeckBuffer, type DeckStyle, type DeckVariant, type RenderInput } from './render';
import { customerDeckFindings, findingsText } from '@/lib/studio-mcp/packs';
import { contactsRemovedNote } from './contacts-note';

// The demo servers' store is not needed here: the fixture hands the deck what the server would read.
vi.mock('../mcp/servers', () => ({ readDemoServer: vi.fn() }));

const { workshop, details } = adventureWorks();
const story = adventureStory(workshop);
const withStory = { ...workshop, deck: story };

const render = (o: Partial<RenderInput> & { style: DeckStyle; variant: DeckVariant }) => renderDeckBuffer({ workshop: withStory, details, locale: 'en-GB', ...o });
const entries = (zip: JSZip) => Object.keys(zip.files).filter((n) => !n.endsWith('/'));
const byNumber = (a: string, b: string) => Number(/(\d+)\.xml$/.exec(a)?.[1]) - Number(/(\d+)\.xml$/.exec(b)?.[1]);
const slideNames = (zip: JSZip) => entries(zip).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort(byNumber);
const read = (zip: JSZip, name: string) => zip.file(name)!.async('string');
const words = (xml: string) => [...xml.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' ');
/** What each slide says, in order. */
async function slideWords(bytes: Buffer): Promise<string[]> {
  const zip = await JSZip.loadAsync(bytes);
  return Promise.all(slideNames(zip).map(async (n) => words(await read(zip, n))));
}

/**
 * Anything that prices the work: the case's money, credits, the return, the case behind them. (A step of the process may name an amount
 * of its own, and a skill's measure may call its targets planning estimates: the deck's own disclaimers are what mark the case.)
 */
const caseMoney = (() => { const c = normaliseCase(workshop.case!, tFor('en-GB')); return [compactMoney(compute(c).money, c.currency, 'en-GB')]; })();
const PRICED = new RegExp(`${caseMoney.map((m) => m.replace(/[$£]/g, '\\$&')).join('|')}|credit|\\bROI\\b|payback|net benefit|planning estimates?(?: —|,) to be measured|these planning estimates|appendix`, 'i');

describe('what a deck is made of', () => {
  const made = {} as Record<string, Awaited<ReturnType<typeof render>>>;
  const combos: [DeckStyle, DeckVariant][] = [
    ['executive', 'internal'], ['executive', 'customer'], ['workshop', 'internal'], ['workshop', 'customer'], ['customer_pre_read', 'internal'], ['customer_pre_read', 'customer'],
  ];
  beforeAll(async () => {
    expect(typeof document).toBe('undefined'); // no browser here: the canvas is not needed
    for (const [style, variant] of combos) made[`${style}/${variant}`] = await render({ style, variant });
  }, 120_000);

  it('makes a valid pptx in every style and variant, with the slides each style is for', async () => {
    const counts: Record<string, number> = {};
    for (const [key, r] of Object.entries(made)) {
      const zip = await JSZip.loadAsync(r.bytes);
      expect(zip.file('[Content_Types].xml')).toBeTruthy();
      expect(zip.file('ppt/presentation.xml')).toBeTruthy();
      expect(slideNames(zip)).toHaveLength(r.slideCount);
      counts[key] = r.slideCount;
    }
    expect(counts['executive/internal']).toBeGreaterThanOrEqual(14);
    expect(counts['executive/customer']).toBe(9);
    expect(counts['workshop/internal']).toBeGreaterThanOrEqual(8);
    expect(counts['workshop/internal']).toBeLessThanOrEqual(10);
    expect(counts['workshop/customer']).toBeGreaterThanOrEqual(8);
    expect(counts['customer_pre_read/customer']).toBeGreaterThanOrEqual(5);
    expect(counts['customer_pre_read/customer']).toBeLessThanOrEqual(7);
    expect(counts['customer_pre_read/internal']).toBe(counts['customer_pre_read/customer']);
  });

  it('keeps the executive deck in the order it always had', async () => {
    const text = (await slideWords(made['executive/internal'].bytes)).map((s) => s.toUpperCase());
    const at = (marker: string) => text.findIndex((s) => s.includes(marker));
    const order = ['REIMAGINATION STUDIO', 'WHAT WE HEARD', 'DEMO MOVIE', 'THE DEMO', 'USE CASE SUMMARY', 'THE PATH TO VALUE', 'VALUE MAP', 'WHAT IT WILL COST', 'HOW IT WORKS', 'STARTED IN PLAIN WORDS', 'MCP APPS', 'NEXT STEPS', 'APPENDIX'].map(at);
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // No slide is hidden: the concept film replaced the hand-off for a recorded demo.
    const zip = await JSZip.loadAsync(made['executive/internal'].bytes);
    const hidden = (await Promise.all(slideNames(zip).map(async (n) => (await read(zip, n)).includes(' show="0"')))).filter(Boolean);
    expect(hidden).toHaveLength(0);
  });

  it('asks for a pilot without passing off a target as a result, with the basis and workings intact', async () => {
    for (const variant of ['internal', 'customer']) {
      const { bytes } = made[`executive/${variant}`];
      const [cover, heard] = await slideWords(bytes);
      expect(cover).toContain('Baseline (source) 61% From evidence Target 85% Assumption Pilot result Not measured yet');
      expect(cover).toContain('The decision: Pilot with the team');
      expect(heard).toContain('We find out when the customer rings us');
      expect(heard).toContain('workshop-notes.md');
    }
    const zip = await JSZip.loadAsync(made['executive/internal'].bytes);
    const notes = words(await read(zip, 'ppt/notesSlides/notesSlide5.xml'));
    expect(notes).toContain('How the figures are worked out:');
    expect(notes).toContain('61% → 85%');
  });

  it('keeps the actual customer colours in app views and uses native shapes for the value ladder', async () => {
    const { bytes } = made['executive/internal'];
    const zip = await JSZip.loadAsync(bytes);
    const slides = await Promise.all(slideNames(zip).map((n) => read(zip, n)));
    const apps = slides.find((s) => words(s).includes('MCP APPS'))!;
    const brand = [...details.values()].find((d) => d.brand)!.brand!;
    for (const color of [brand.primary, brand.accent]) expect(apps).toContain(`val="${color.slice(1).toUpperCase()}"`);
    const ladder = slides.find((s) => words(s).includes('THE PATH TO VALUE'))!;
    expect(ladder.match(/<a:prstGeom prst="roundRect"/g)?.length).toBeGreaterThanOrEqual(5);
  });

  it('writes speaker notes in the internal variant and none at all in the customer variant', async () => {
    for (const [key, r] of Object.entries(made)) {
      const zip = await JSZip.loadAsync(r.bytes);
      const notes = entries(zip).filter((n) => n.startsWith('ppt/notesSlides/'));
      const text = await deckText(r.bytes);
      if (key.endsWith('/internal')) {
        expect(notes.length).toBeGreaterThan(0);
        expect(text).toContain('TALKTRACK-COVER');
      } else {
        expect(notes).toEqual([]);
        expect(text).not.toContain('TALKTRACK');
        expect(await read(zip, '[Content_Types].xml')).not.toContain('notesSlide+xml');
        for (const n of entries(zip).filter((e) => /^ppt\/slides\/_rels\//.test(e))) expect(await read(zip, n)).not.toContain('notesSlide');
      }
    }
  });

  it('keeps the talk track for the slides the style has, and only those', async () => {
    const text = await deckText(made['customer_pre_read/internal'].bytes);
    for (const k of ['COVER', 'HEARD', 'TODAY', 'AGENT', 'DEMO', 'NEXT']) expect(text).toContain(`TALKTRACK-${k}:`);
    for (const k of ['COST', 'VIDEO', 'OUTCOME', 'OUTCOMES']) expect(text).not.toContain(`TALKTRACK-${k}:`);
  });

  it('shows the money, the credits and the case only in the executive deck for the people who own the case', async () => {
    const priced = await deckText(made['executive/internal'].bytes);
    expect(priced).toContain(caseMoney[0]);
    expect(priced).toMatch(/credit/i);
    expect(priced).toMatch(/planning estimate/i);
    for (const key of Object.keys(made).filter((k) => k !== 'executive/internal')) {
      const text = await deckText(made[key].bytes);
      expect(text, key).not.toMatch(PRICED);
      // What the deck is about is still there.
      expect(text, key).toContain('Keep every click-and-collect promise');
      expect(text, key).toMatch(/61% → 85%/);
    }
  });

  it('leaves the movie’s placeholder out of a deck for the customer', async () => {
    const hint = tFor('en-GB')('deck.videoHint');
    expect(await deckText(made['workshop/customer'].bytes)).not.toContain(hint);
    expect(await deckText(made['executive/customer'].bytes)).not.toContain(hint);
    expect(await deckText(made['workshop/internal'].bytes)).toContain(hint);
    expect(await deckText(made['executive/internal'].bytes)).toContain(hint);
  });

  it('puts the audience in the speaker notes of the cover, never on a slide', async () => {
    const internal = await render({ style: 'workshop', variant: 'internal', audience: 'customer business sponsor' });
    const zip = await JSZip.loadAsync(internal.bytes);
    expect(await read(zip, 'ppt/notesSlides/notesSlide1.xml')).toContain('Audience: customer business sponsor');
    expect(words(await read(zip, 'ppt/slides/slide1.xml'))).not.toContain('business sponsor');
    const customer = await render({ style: 'workshop', variant: 'customer', audience: 'customer business sponsor' });
    expect(await deckText(customer.bytes)).not.toContain('business sponsor');
  });

  it('builds a deck from the default texts when the workshop has no saved story', async () => {
    for (const style of ['executive', 'workshop', 'customer_pre_read'] as const) {
      const r = await renderDeckBuffer({ workshop, details, locale: 'en-GB', style, variant: 'customer' });
      expect(r.slideCount).toBeGreaterThanOrEqual(5);
      const text = await deckText(r.bytes);
      expect(text).toContain('Click-and-collect order promise recovery');
      expect(text, style).not.toMatch(PRICED);
    }
    // The next steps of a deck that is not priced say what the pilot measures, not what it costs.
    const pre = await deckText((await renderDeckBuffer({ workshop, details, locale: 'en-GB', style: 'customer_pre_read', variant: 'customer' })).bytes);
    expect(pre).toContain('Measure the outcome');
    expect(pre).not.toMatch(/Validate the case/);
  });

  it('works without the demo servers’ details', async () => {
    const r = await renderDeckBuffer({ workshop: withStory, details: new Map(), locale: 'en-GB', style: 'workshop', variant: 'customer' });
    expect(await deckText(r.bytes)).toContain('MCP APPS');
  });

  it('leaves out an email address or telephone number the Studio wrote, in the deck’s language, and says on which slides; the internal copy keeps them', async () => {
    // A quote the story kept from the evidence, and a demo step's prompt: words the Studio wrote, which nobody can find in an input file.
    const contacts = (locale: string) => ({
      ...story, locale: locale as typeof story.locale,
      heard: story.heard.map((h, i) => (i === 0 ? { ...h, quote: 'Send it to jo.bloggs@contoso.com, he checks it' } : h)),
      next: story.next.map((n, i) => (i === 0 ? { ...n, detail: 'Ring the store desk on +44 20 7946 0000 to book it.' } : n)),
    });
    const customer = await render({ workshop: { ...workshop, deck: contacts('en-GB') }, style: 'customer_pre_read', variant: 'customer' });
    const text = await deckText(customer.bytes);
    expect(text).toContain('Send it to [email address], he checks it');
    expect(text).toContain('Ring the store desk on [telephone number] to book it.');
    expect(text).not.toMatch(/jo\.bloggs|7946/);
    const shown = (await slideWords(customer.bytes)).flatMap((s, i) => (/\[(email address|telephone number)\]/.test(s) ? [i + 1] : []));
    expect(customer.contactsRemoved).toEqual({ emails: 1, phones: 1, slides: shown });
    // What the Downloads tab says, in the person's language.
    const onSlides = shown.length > 1 ? `slides ${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : `slide ${shown[0]}`;
    expect(contactsRemovedNote(customer.contactsRemoved!, tFor('en-GB'), 'en-GB'))
      .toBe(`The customer copy leaves out 2 contact details on ${onSlides}: email addresses and telephone numbers never go to a customer.`);
    expect(contactsRemovedNote({ emails: 1, phones: 0, slides: [2, 5] }, tFor('de-DE'), 'de-DE'))
      .toBe('Die Fassung für den Kunden lässt eine Kontaktangabe auf den Folien 2 und 5 weg: E-Mail-Adressen und Telefonnummern gehen nie an einen Kunden.');
    const internal = await render({ workshop: { ...workshop, deck: contacts('en-GB') }, style: 'customer_pre_read', variant: 'internal' });
    expect(await deckText(internal.bytes)).toContain('jo.bloggs@contoso.com');
    expect(internal.contactsRemoved).toBeUndefined();
    const german = await render({ workshop: { ...workshop, deck: contacts('de-DE') }, locale: 'de-DE', style: 'customer_pre_read', variant: 'customer' });
    expect(await deckText(german.bytes)).toContain('[E-Mail-Adresse]');
    // A deck with none says nothing.
    expect(made['customer_pre_read/customer'].contactsRemoved).toBeUndefined();
  });

  it('still refuses the account’s identifiers in a deck for the customer, naming the slides they are on and their headings', async () => {
    const w = { ...workshop, deck: { ...story, heard: story.heard.map((h, i) => (i === 0 ? { ...h, quote: 'Account 4242421 owns it' } : h)) } };
    const r = await render({ workshop: w, style: 'customer_pre_read', variant: 'customer' });
    const slide = (await slideWords(r.bytes)).findIndex((s) => s.includes('4242421')) + 1;
    expect(slide).toBeGreaterThan(0);
    const found = await customerDeckFindings(r.bytes, { tpid: 4242421 });
    // The heading a reader finds the slide by: its eyebrow, the same in the internal copy.
    expect(found).toEqual([{ what: FOUND.tpid, slides: [{ slide, title: 'WHAT WE HEARD' }] }]);
    expect(findingsText(found)).toBe(`${FOUND.tpid} (slide ${slide}, "WHAT WE HEARD")`);
    expect(findingsText([{ what: FOUND.opportunity, slides: [{ slide: 2, title: 'TODAY' }, { slide: 6, title: '' }] }, { what: FOUND.tpid, slides: [] }]))
      .toBe(`${FOUND.opportunity} (slide 2, "TODAY"; slide 6) and ${FOUND.tpid} (in the file's properties)`);
    expect(await customerDeckFindings(made['customer_pre_read/customer'].bytes, { tpid: 4242421 })).toEqual([]);
  });
});

describe('placeholders for pictures', () => {
  it('reports a hero on the cover and a closing picture on the next steps, named in the slides', async () => {
    const r = await render({ style: 'executive', variant: 'internal' });
    const zip = await JSZip.loadAsync(r.bytes);
    expect(r.slots.map((s) => s.slot_id)).toEqual(['hero', 'closing']);
    const [hero, closing] = r.slots;
    expect(hero).toMatchObject({ slide_number: 1, shape_name: 'RS Image Slot - hero' });
    const text = await slideWords(r.bytes);
    expect(text[closing.slide_number - 1].toUpperCase()).toContain('NEXT STEPS');
    expect(closing.shape_name).toBe('RS Image Slot - closing');
    for (const slot of r.slots) {
      const xml = await read(zip, `ppt/slides/slide${slot.slide_number}.xml`);
      const shape = new RegExp(`<p:cNvPr id="\\d+" name="${slot.shape_name}" descr="[^"]+"[^>]*>[\\s\\S]*?<a:ext cx="(\\d+)" cy="(\\d+)"`).exec(xml);
      expect(shape, slot.shape_name).toBeTruthy();
      // Its size in pixels is its size in inches at 96 to the inch.
      expect(slot.width_px).toBe(Math.round(Number(shape![1]) / 9525));
      expect(slot.height_px).toBe(Math.round(Number(shape![2]) / 9525));
    }
    expect(hero.width_px).toBeGreaterThan(closing.width_px);
    expect(hero.height_px).toBeGreaterThan(closing.height_px);
  });

  it('writes each prompt from the workshop, with no text, logos or faces in the picture', async () => {
    const r = await render({ style: 'customer_pre_read', variant: 'customer', displayCustomer: 'A banking organisation' });
    for (const slot of r.slots) {
      expect(slot.suggested_prompt).toContain('A banking organisation');
      expect(slot.suggested_prompt).toContain('Click-and-collect order promise recovery');
      expect(slot.suggested_prompt).not.toContain('Adventure Works');
      expect(slot.suggested_prompt).toMatch(/no text/);
      expect(slot.alt_text).toBeTruthy();
    }
    expect(r.slots[0].suggested_prompt).toMatch(/^Editorial photograph for A banking organisation: /);
    expect(r.slots[0].suggested_prompt).toMatch(/no logos, no recognisable faces\.$/);
    expect(r.slots[1].suggested_prompt).toMatch(/^Abstract illustration of work flowing smoothly from many documents into one reviewed answer/);
  });

  it('leaves them out when asked', async () => {
    const none = await render({ style: 'workshop', variant: 'customer', imageSlots: false });
    expect(none.slots).toEqual([]);
    const zip = await JSZip.loadAsync(none.bytes);
    for (const n of slideNames(zip)) expect(await read(zip, n)).not.toContain('RS Image Slot');
    // Without placeholders the cover has one picture fewer.
    const some = await render({ style: 'workshop', variant: 'customer' });
    expect(some.slideCount).toBe(none.slideCount);
    expect(some.bytes.length).toBeGreaterThan(none.bytes.length);
  });
});

describe('for another customer, in another language', () => {
  it('shows the name it is given instead of the customer’s, on the cover and in every footer', async () => {
    const r = await render({ style: 'workshop', variant: 'customer', displayCustomer: 'A banking organisation' });
    const zip = await JSZip.loadAsync(r.bytes);
    expect(words(await read(zip, 'ppt/slides/slide1.xml')).toUpperCase()).toContain('A BANKING ORGANISATION');
    const layouts = await Promise.all(entries(zip).filter((n) => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(n)).map((n) => read(zip, n)));
    expect(layouts.join('')).toContain('A banking organisation');
    expect(layouts.join('')).not.toContain('Adventure Works');
    expect(zip.file('docProps/core.xml')).toBeTruthy();
  });

  it('draws each deck in its own language, even when two are made together', async () => {
    const plain = { ...workshop, deck: undefined };
    const [en, ja] = await Promise.all([
      renderDeckBuffer({ workshop: plain, details, locale: 'en-GB', style: 'customer_pre_read', variant: 'customer' }),
      renderDeckBuffer({ workshop: plain, details, locale: 'ja-JP', style: 'customer_pre_read', variant: 'customer' }),
    ]);
    const [enZip, jaZip] = await Promise.all([JSZip.loadAsync(en.bytes), JSZip.loadAsync(ja.bytes)]);
    const xml = async (zip: JSZip) => (await Promise.all(slideNames(zip).map((n) => read(zip, n)))).join('');
    const [enXml, jaXml] = await Promise.all([xml(enZip), xml(jaZip)]);
    expect(enXml).toContain('typeface="Segoe UI"');
    expect(enXml).not.toContain('Yu Gothic UI');
    expect(enXml).toContain('lang="en-GB"');
    expect(jaXml).toContain('typeface="Yu Gothic UI"');
    expect(jaXml).not.toContain('typeface="Segoe UI"');
    expect(jaXml).toContain('lang="ja-JP"');
    expect(jaXml).not.toContain('lang="en-GB"');
  });

  it('falls back to English (UK) for a language it does not know, and refuses a style it does not know', async () => {
    const r = await renderDeckBuffer({ workshop, details, locale: 'xx-XX' as never, style: 'workshop', variant: 'customer' });
    expect(await deckText(r.bytes)).toContain('WHAT WE HEARD');
    await expect(renderDeckBuffer({ workshop, details, locale: 'en-GB', style: 'poster' as never, variant: 'customer' })).rejects.toThrow(/Unknown deck style/);
    await expect(renderDeckBuffer({ workshop, details, locale: 'en-GB', style: 'workshop', variant: 'public' as never })).rejects.toThrow(/Unknown deck variant/);
  });
});

describe('the cost against outcome chart', () => {
  const EMU = 914400;
  type Shape = { prst: string; x: number; y: number; w: number; h: number; text: string };
  const shapes = (xml: string): Shape[] => [...xml.matchAll(/<p:sp>([\s\S]*?)<\/p:sp>/g)].map((m) => {
    const off = /<a:off x="(-?\d+)" y="(-?\d+)"\/>/.exec(m[1]), ext = /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(m[1]);
    return {
      prst: /prst="(\w+)"/.exec(m[1])?.[1] ?? '', x: Number(off?.[1]) / EMU, y: Number(off?.[2]) / EMU, w: Number(ext?.[1]) / EMU, h: Number(ext?.[2]) / EMU,
      text: words(m[1]),
    };
  });
  /** A case with three outcomes worth money, an app on Copilot Managed Runtime, another running cost and a risk adjustment: a key of nine entries. */
  const rich = (): Case => {
    const c = structuredClone(normaliseCase(workshop.case!, tFor('en-GB')));
    const paid = c.outcomes.find((o) => o.worth)!;
    // The outcomes given money here are set in full, so the chart's sizes do not follow whatever the sample's case measures them in.
    const percent = (from: number, to: number) => ({ unit: '%' as const, better: 'up' as const, baseline: { value: from, basis: 'evidence' as const }, target: { value: to, basis: 'assumption' as const }, share: undefined, effect: undefined });
    c.outcomes = c.outcomes.map((o, i) => (o.worth ? o
      : i === 0 ? { ...o, ...percent(61, 85), kind: 'value', noMoney: undefined, worth: { value: 38, basis: 'assumption', label: 'Margin kept on each recovered order' }, scale: paid.scale ?? { value: 17400, basis: 'input', label: 'At-risk orders a year' } }
      : i === 2 ? { ...o, ...percent(50, 95), kind: 'cash', noMoney: undefined, worth: { value: 4.2, basis: 'research', label: 'Cost of a call avoided' }, scale: { value: 26000, basis: 'input', label: 'Where-is-my-order calls a year' } }
      : o));
    c.riskAdjustment = { value: 15, basis: 'assumption' };
    c.cost.other = { value: 1140, basis: 'assumption', label: 'transfers and assembly for the extra recoveries' };
    c.cost.app = {
      label: 'Recovery board app', users: { value: 120, basis: 'input' }, calls: { value: 400, basis: 'assumption' }, rate: { value: 0.01, basis: 'research' },
      workiqCalls: { value: 60, basis: 'assumption' }, workiqRate: { value: 0.1, basis: 'research' },
    };
    return c;
  };
  /** The case slide's chart: the plot between its gridlines, the key's entries, and the figures drawn on the columns. */
  async function chart(c: Case, locale: 'en-GB' | 'de-DE' = 'en-GB') {
    const r = await renderDeckBuffer({ workshop: { ...withStory, case: c }, details, locale, style: 'executive', variant: 'internal' });
    const zip = await JSZip.loadAsync(r.bytes);
    for (const name of slideNames(zip)) {
      const all = shapes(await read(zip, name));
      const title = all.find((s) => s.text === tFor(locale)('case.chartTitle').toLocaleUpperCase(locale));
      if (!title) continue;
      const card = all.filter((s) => s.x >= title.x - 0.3);
      const grid = card.filter((s) => s.prst === 'line' && s.h === 0 && s.w > 1);
      const top = Math.min(...grid.map((g) => g.y)), bottom = Math.max(...grid.map((g) => g.y));
      const swatches = card.filter((s) => s.prst === 'rect' && Math.abs(s.w - 0.11) < 0.005 && Math.abs(s.h - 0.11) < 0.005);
      return { plot: bottom - top, plotRight: Math.max(...grid.map((g) => g.x + g.w)), swatches, texts: card.filter((s) => s.text) };
    }
    throw new Error('No case slide.');
  }

  it('keeps the columns tall enough to read, with the key beside them, however many entries the key has', async () => {
    const { plot, plotRight, swatches, texts } = await chart(rich());
    expect(plot).toBeGreaterThan(1.6);
    // Nine entries, all beside the plot rather than under it.
    expect(swatches).toHaveLength(9);
    for (const sw of swatches) expect(sw.x).toBeGreaterThan(plotRight);
    // The figures on the outcome column are drawn (taller than the axis's and the totals'), and so is the share the risk adjustment takes off.
    expect(texts.filter((t) => /^£\d+K$/.test(t.text) && t.h > 0.2).length).toBeGreaterThanOrEqual(2);
    expect(texts.map((t) => t.text)).toEqual(expect.arrayContaining(['−15%']));
    const plain = await chart(normaliseCase(workshop.case!, tFor('en-GB')));
    expect(plain.plot).toBeGreaterThan(1.6);
  });

  it('breaks a long range after its dash and gives the axis the room its figures need, in a language that writes money in full', async () => {
    const { texts } = await chart(rich(), 'de-DE');
    const range = texts.find((t) => /–/.test(t.text) && /£/.test(t.text))!;
    expect(range.text).toMatch(/^[\d.]+\s£– [\d.]+\s£$/);
    const left = Math.min(...texts.map((t) => t.x));
    const axis = texts.filter((t) => Math.abs(t.x - left) < 0.001 && /£/.test(t.text));
    expect(axis.length).toBeGreaterThanOrEqual(3);
    for (const a of axis) expect(a.w).toBeGreaterThanOrEqual((emWidth(a.text, false) * 8) / 72);
  });
});

describe('how long it takes', () => {
  it('renders the sample deck in a few seconds, without a browser', async () => {
    const t0 = Date.now();
    await render({ style: 'executive', variant: 'internal' });
    const first = Date.now() - t0;
    const t1 = Date.now();
    const r = await render({ style: 'executive', variant: 'internal' });
    const second = Date.now() - t1;
    console.info(`Rendered the ${r.slideCount}-slide sample deck (${Math.round(r.bytes.length / 1024)} KB) in ${first} ms, then in ${second} ms.`);
    expect(first).toBeLessThan(8000);
    expect(second).toBeLessThan(8000);
  });
});
