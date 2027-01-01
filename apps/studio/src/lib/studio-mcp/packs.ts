import JSZip from 'jszip';
import { addArtifact, freshTag, type StoredArtifact } from './artifacts';
import { registerCandidate } from './candidates';
import { deckMetaText, deckText, renderDeckBuffer, tagDeck, type ContactsRemoved, type DeckMedia, type DeckStyle } from '../deck/render';
import { slideWords } from '../deck/package';
import { serverDetails } from '../deck/details';
import { cleanFileName } from '../evidence';
import { buildScenarioPlugin, scanInternalIdentifiers, type Identifiers, type PluginValidation, type ScenarioPlugin } from '../export/scenario';
import { loadSkills } from '../export/plugin';
import type { Locale } from '../i18n/locales';
import { LIBRARY_USER } from '../identity/library';
import type { User } from '../identity/session';
import { hostedId } from '../mcp/hosting';
import type { Workshop } from '../model';
import type { PackData } from '../pack/types';
import type { CustomerJourney } from '../position/journey';
import type { Persona } from '../position/format';
import { CODES, ToolError } from './errors';
import type { AccountLinks, Audience } from './types';

/** The MIME type of a PowerPoint deck. */
export const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
/** The MIME type of a ZIP archive, such as a Cowork plugin. */
export const ZIP = 'application/zip';
/** What each deck style is called in its file's name, after the organisation and the workshop's title. */
export const STYLE_LABEL: Record<DeckStyle, string> = {
  executive: 'Deck', workshop: 'Workshop demonstration', customer_pre_read: 'Pre-read',
  discovery: 'Workshop 1 discovery', build: 'Workshop 2 build', pilot: 'Pilot plan', readout: 'Pilot readout', account_plan: 'Sponsor prep', account_briefing: 'Account plan',
};

/** An account's identifiers (its number, CRM account and opportunities, engagement ID), which a file for the organisation must not carry. */
export const identifiersOf = (links?: AccountLinks): Identifiers => ({
  tpid: links?.tpid, msxAccountId: links?.msx_account_id, opportunityNumbers: links?.msx_opportunity_numbers, engagementHubId: links?.engagement_hub_id,
});

/** A file name with the build tag before its extension, kept whole however long the rest is. */
export function taggedName(base: string, tag: string, ext: string): string {
  const room = Math.max(20, 150 - ext.length - tag.length - 3);
  return `${cleanFileName(base).slice(0, room).trim()} (${tag})${ext}`;
}

/**
 * A deck's name before its build tag: the organisation, the workshop's title and the deck. The account plan deck (the account briefing) is the
 * account's, whichever of its workshops keeps the position: "<organisation> - Account plan".
 */
export const deckBaseName = (customer: string, workshopTitle: string, style: DeckStyle) =>
  (style === 'account_briefing' ? `${customer} - ${STYLE_LABEL[style]}` : `${customer} - ${workshopTitle} - ${STYLE_LABEL[style]}`);

type Where = {
  /** The name shown on the file and in the deck: the organisation's, or for the library a description such as "A banking organisation". */
  displayCustomer: string;
  /** The organisation to record against the artifact (none in the library). */
  customerName?: string;
  links?: AccountLinks;
  /** Identifiers a file to share must not carry, when they are not the file's own account (a library copy of an organisation's pack). */
  scanLinks?: AccountLinks;
  /** Names a file to share must not contain (the organisation a library copy was made from). */
  forbidNames?: string[];
  scenarioId?: string;
  locale: Locale;
};

/** The names (case-insensitive) that appear in a text, for refusing a library file that still names its source organisation. */
export function namesIn(text: string, names: string[] = []): string[] {
  const hay = text.toLowerCase();
  return names.filter((n) => n.trim().length >= 3 && hay.includes(n.trim().toLowerCase()));
}

/** Something a deck for the organisation must not carry, and the slides it is on, with their headings. */
export type DeckFinding = { what: string; slides: { slide: number; title: string }[] };

/**
 * What a deck for the organisation still carries that must not reach the organisation (the account's identifiers, the name of the organisation a
 * library copy was made from, any contact detail left), each with the slides it is on and their headings, so that the person can find it.
 */
export async function customerDeckFindings(bytes: Buffer, ids: Identifiers, forbidNames?: string[]): Promise<DeckFinding[]> {
  const scan = (text: string) => [...scanInternalIdentifiers(text, ids), ...namesIn(text, forbidNames).map(() => 'the name of the organisation it was made from')];
  // The slides and the file's properties each on their own, so that the end of one cannot run into the start of the next.
  const found = new Set([...scan(await deckText(bytes)), ...scan(await deckMetaText(bytes))]);
  if (!found.size) return [];
  const slides = await slideWords(bytes);
  return [...found].map((what) => ({ what, slides: slides.filter((s) => scan(s.text).includes(what)).map(({ slide, title }) => ({ slide, title })) }));
}

/** 'the account number (slide 3, "WHAT WE HEARD") and an email address (in the file's properties)'. */
export function findingsText(found: DeckFinding[]): string {
  const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0] ?? '');
  const where = (f: DeckFinding) => (f.slides.length ? f.slides.map((s) => `slide ${s.slide}${s.title ? `, "${s.title}"` : ''}`).join('; ') : 'in the file\'s properties');
  return list(found.map((f) => `${f.what} (${where(f)})`));
}

/** All the text of a zip's text files, for scans. */
export async function zipText(bytes: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  const parts: string[] = [];
  for (const [name, file] of Object.entries(zip.files)) {
    if (!file.dir && /\.(md|json|txt|ya?ml|csv|xml|py|js)$/i.test(name)) parts.push(`${name}\n${await file.async('string')}`);
  }
  return parts.join('\n');
}

/** What makeDeck is asked for: whose deck and in which language, its style, whether it is for the organisation, and what it carries. */
export type DeckRequest = Where & { style: DeckStyle; variant: Audience; audience?: string; media?: DeckMedia; pack?: PackData; journey?: CustomerJourney; personas?: Persona[] };

/** Renders a deck for a workshop, gives it a build tag, checks a deck to share for internal identifiers, and stores it as an artifact. */
export async function makeDeck(user: User, workshop: Workshop, o: DeckRequest): Promise<{ artifact: StoredArtifact; slots: StoredArtifact['slots']; contactsRemoved?: ContactsRemoved }> {
  const details = await serverDetails(workshop);
  const rendered = await renderDeckBuffer({
    workshop, details, locale: o.locale, style: o.style, variant: o.variant, audience: o.audience, displayCustomer: o.displayCustomer, imageSlots: true,
    ...(o.media ? { media: o.media } : {}), ...(o.pack ? { pack: o.pack } : {}), ...(o.journey ? { journey: o.journey } : {}), ...(o.personas ? { personas: o.personas } : {}),
  });
  const tag = await freshTag(user, user.partition === LIBRARY_USER.partition ? [] : [LIBRARY_USER]);
  const bytes = await tagDeck(rendered.bytes, tag, o.variant === 'internal' ? o.media?.film?.data : undefined);
  // The workshop's title is part of the name of the file, which an organisation sees and a tracking email repeats.
  const fileName = taggedName(deckBaseName(o.displayCustomer, workshop.name, o.style), tag, '.pptx');
  if (o.variant === 'customer') {
    // Everything an organisation can read: the slides, the document properties and pictures' descriptions, and the name of the file. A contact
    // detail never gets this far (renderDeckBuffer leaves it out); what is left is refused with the slides it is on.
    const ids = identifiersOf(o.scanLinks ?? o.links);
    const found = await customerDeckFindings(bytes, ids, o.forbidNames);
    if (found.length) {
      throw new ToolError(CODES.VALIDATION_FAILED, `The deck to share contains ${findingsText(found)}.`,
        'Find it under the same heading in the internal copy, remove it from the workshop where it comes from (the analysis, the notes or the story) and create the deck again.');
    }
    const inName = [...scanInternalIdentifiers(fileName, ids), ...namesIn(fileName, o.forbidNames).map(() => 'the name of the organisation it was made from')];
    if (inName.length) {
      throw new ToolError(CODES.VALIDATION_FAILED, `The file name of the deck to share contains ${[...new Set(inName)].join(' and ')}.`, 'The workshop title is part of the file name: rename the workshop without account identifiers or contact details, then create the deck again.');
    }
  }
  const artifact = await addArtifact(user, {
    workshopId: workshop.id, kind: 'presentation', fileName, mime: PPTX, bytes,
    buildTag: tag, audience: o.variant, customerName: o.customerName, tpid: o.links?.tpid, links: o.links, workshopTitle: workshop.name, scenarioId: o.scenarioId,
    slots: rendered.slots, deck: { style: o.style, variant: o.variant, audience: o.audience, locale: o.locale },
  });
  if (o.variant === 'customer' && user.partition !== LIBRARY_USER.partition) await registerCandidate(user, workshop.id);
  return { artifact, slots: rendered.slots, ...(rendered.contactsRemoved ? { contactsRemoved: rendered.contactsRemoved } : {}) };
}

/** What makePlugin is asked for: whose it is and in which language, its version and audience, its skills, connectors and task finder. */
export type PluginRequest = Where & {
  version: string; audience: Audience; includeConnectors: boolean; includeTaskFinder: boolean; taskFinder?: string; skillIds?: string[]; displayName?: string;
};

/** Packages a workshop's skills as a Cowork plugin with its own build tag, validates it, and stores it as an artifact. */
export async function makePlugin(user: User, workshop: Workshop, o: PluginRequest): Promise<{ artifact: StoredArtifact; validation: PluginValidation; connectors: Omit<ScenarioPlugin['connectors'][number], 'server_ref_id'>[]; tag: string }> {
  const skills = await loadSkills(user, workshop, o.skillIds ?? []);
  const tag = await freshTag(user, user.partition === LIBRARY_USER.partition ? [] : [LIBRARY_USER]);
  const built = await buildScenarioPlugin({
    user, workshop, skills, version: o.version, audience: o.audience, includeConnectors: o.includeConnectors, includeTaskFinder: o.includeTaskFinder, taskFinder: o.taskFinder,
    buildTag: tag, identifiers: identifiersOf(o.scanLinks ?? o.links), displayName: o.displayName, locale: o.locale,
  });
  if (o.audience === 'customer' && o.forbidNames?.length && namesIn(await zipText(built.zip), o.forbidNames).length) {
    built.validation.errors.push('The package to share contains the name of the organisation it was made from.');
    built.validation.passed = false;
    built.validation.customer_safe = false;
  }
  // The hosted servers the plugin connects to know the plugin's build tag through this list.
  const byRef = new Map(workshop.servers.filter((s) => s.token).map((s) => [s.id, hostedId(s.token!)]));
  const serverIds = built.connectors.map((c) => byRef.get(c.server_ref_id)).filter((id): id is string => Boolean(id));
  const artifact = await addArtifact(user, {
    workshopId: workshop.id, kind: 'cowork_plugin', fileName: built.fileName, mime: ZIP, bytes: built.zip, buildTag: tag, audience: built.validation.passed ? o.audience : 'internal',
    customerName: o.customerName, tpid: o.links?.tpid, links: o.links, workshopTitle: workshop.name, scenarioId: o.scenarioId, validation: built.validation, serverIds,
  });
  if (o.audience === 'customer' && built.validation.passed && user.partition !== LIBRARY_USER.partition) await registerCandidate(user, workshop.id);
  return { artifact, validation: built.validation, connectors: built.connectors.map(({ server_ref_id: _ref, ...c }) => c), tag };
}
