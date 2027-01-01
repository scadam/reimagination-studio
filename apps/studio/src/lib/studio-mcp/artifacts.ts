import { createHash, randomBytes, randomInt } from 'node:crypto';
import { destination } from '../destination';
import type { User } from '../identity/session';
import type { WorkshopFile } from '../model';
import { rewriteJson, getJson, store } from '../store';
import type { AccountLinks, ArtifactDestination, ArtifactInfo, ArtifactKind, Audience, ImageSlot } from './types';

/**
 * The files the connector produced for a person: decks, Cowork plugins, MCP server packages. The bytes live beside the workshop they
 * belong to (`w/<workshop>/artifacts/<id>/file`, so deleting the workshop deletes them) and one small index per person lists them, so
 * that finding an artifact by build tag, file name or account costs one read.
 */
export type StoredArtifact = ArtifactInfo & {
  links?: AccountLinks;
  workshop_title?: string;
  scenario_id?: string;
  slots?: ImageSlot[];
  /** The slots of a deck that already hold a picture. */
  applied_slots?: string[];
  deck?: { style: string; variant: Audience; audience?: string; locale: string };
  validation?: { passed: boolean; customer_safe?: boolean; errors: string[]; warnings: string[] };
  /** The demo servers (hosting ids, see mcp/hosting.ts) a plugin connects to, so that a hosted server can show which plugins use it. */
  server_ids?: string[];
  /** Set when image placement made a newer version of the same deck. */
  superseded_by?: string;
};
type Index = { version: 1; items: StoredArtifact[] };

const indexKey = (partition: string) => `u/${partition}/mcp/artifacts.json`;
const fileKey = (user: Pick<User, 'partition'>, workshopId: string, artifactId: string) => `u/${user.partition}/w/${workshopId}/artifacts/${artifactId}/file`;
const empty = (): Index => ({ version: 1, items: [] });

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
/** A build tag anywhere in a text, such as a file name or a tracking email: RS- and six base-32 characters. */
export const TAG_IN = /RS-[A-Z2-7]{6}/;
/** A new random build tag; freshTag gives one that no file carries yet. */
export const newTag = (): string => `RS-${Array.from({ length: 6 }, () => B32[randomInt(32)]).join('')}`;
/** A new random artifact ID, art_ and 18 hex digits: the only shape a signed download link accepts. */
export const newArtifactId = (): string => `art_${randomBytes(9).toString('hex')}`;

/** Every file in this person's (or the library's) index, superseded versions included. */
export async function readIndex(user: Pick<User, 'partition'>): Promise<StoredArtifact[]> {
  return (await getJson<Index>(indexKey(user.partition)))?.items ?? [];
}

/** A tag no artifact of this person (or of the library) carries yet. */
export async function freshTag(user: Pick<User, 'partition'>, also: Pick<User, 'partition'>[] = []): Promise<string> {
  const taken = new Set((await Promise.all([user, ...also].map(readIndex))).flat().map((a) => a.build_tag));
  for (let i = 0; i < 20; i++) {
    const tag = newTag();
    if (!taken.has(tag)) return tag;
  }
  return newTag();
}

/** A file to keep, with what its index entry records: its workshop, kind, name, type, version, build tag, audience and account. */
export type NewArtifact = {
  workshopId: string; kind: ArtifactKind; fileName: string; mime: string; bytes: Buffer;
  version?: number; buildTag?: string; audience?: Audience; customerName?: string; tpid?: number; links?: AccountLinks;
  workshopTitle?: string; scenarioId?: string; slots?: ImageSlot[]; deck?: StoredArtifact['deck']; validation?: StoredArtifact['validation'];
  serverIds?: string[]; supersedes?: string; appliedSlots?: string[];
};

/** Keeps a file beside its workshop and lists it in the person's index (marking the version it supersedes); returns its entry. */
export async function addArtifact(user: User, input: NewArtifact): Promise<StoredArtifact> {
  const meta: StoredArtifact = {
    artifact_id: newArtifactId(), workshop_id: input.workshopId, kind: input.kind, file_name: input.fileName, mime_type: input.mime,
    bytes: input.bytes.length, sha256: createHash('sha256').update(input.bytes).digest('hex'), created_at: new Date().toISOString(), version: input.version ?? 1,
    ...(input.buildTag ? { build_tag: input.buildTag } : {}), ...(input.audience ? { audience: input.audience } : {}),
    ...(input.customerName ? { customer_name: input.customerName } : {}), ...(input.tpid ? { tpid: input.tpid } : {}),
    ...(input.links && Object.keys(input.links).length ? { links: input.links } : {}), ...(input.workshopTitle ? { workshop_title: input.workshopTitle } : {}),
    ...(input.scenarioId ? { scenario_id: input.scenarioId } : {}), ...(input.slots ? { slots: input.slots } : {}), ...(input.appliedSlots?.length ? { applied_slots: input.appliedSlots } : {}), ...(input.deck ? { deck: input.deck } : {}),
    ...(input.validation ? { validation: input.validation } : {}), ...(input.serverIds?.length ? { server_ids: input.serverIds } : {}),
  };
  await store().putBytes(fileKey(user, input.workshopId, meta.artifact_id), input.bytes, input.mime);
  await rewriteJson<Index, void>(indexKey(user.partition), empty, (index) => {
    if (input.supersedes) for (const item of index.items) if (item.artifact_id === input.supersedes) item.superseded_by = meta.artifact_id;
    index.items.push(meta);
  });
  return meta;
}

/** One file by its ID, looked up in this person's own index only. */
export async function findStored(user: Pick<User, 'partition'>, artifactId: string): Promise<StoredArtifact | undefined> {
  return (await readIndex(user)).find((a) => a.artifact_id === artifactId);
}

/** The bytes of a file in this person's space, or null when they are gone (with their workshop, for instance). */
export async function artifactBytes(user: Pick<User, 'partition'>, meta: Pick<StoredArtifact, 'workshop_id' | 'artifact_id'>): Promise<Buffer | null> {
  return store().getBytes(fileKey(user, meta.workshop_id, meta.artifact_id));
}

/** The artifacts of one workshop that are current: older versions of a deck stay readable by id but are not listed. */
export async function listForWorkshop(user: Pick<User, 'partition'>, workshopId: string): Promise<StoredArtifact[]> {
  return (await readIndex(user)).filter((a) => a.workshop_id === workshopId && !a.superseded_by).sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/** Called when a workshop is deleted: its files go with its folder, so only the index needs tidying. */
export async function forgetWorkshop(user: Pick<User, 'partition'>, workshopId: string): Promise<void> {
  const current = await getJson<Index>(indexKey(user.partition));
  if (!current?.items.some((a) => a.workshop_id === workshopId)) return;
  await rewriteJson<Index, void>(indexKey(user.partition), empty, (index) => { index.items = index.items.filter((a) => a.workshop_id !== workshopId); });
}

/** contract 2.17.0: where a file goes, as the Downloads tab sorts it (lib/destination.ts), in the contract's words. */
export const destinationOf = (a: Pick<ArtifactInfo, 'kind' | 'audience'>): ArtifactDestination =>
  destination({ kind: a.kind, audience: a.audience }).replace('-', '_') as ArtifactDestination;

/** A kept file as the tools describe it, without the index's own fields (account links, image slots, validation, the deck's settings). */
export const toInfo = (a: StoredArtifact): ArtifactInfo => ({
  artifact_id: a.artifact_id, workshop_id: a.workshop_id, kind: a.kind, file_name: a.file_name, mime_type: a.mime_type, bytes: a.bytes, sha256: a.sha256,
  created_at: a.created_at, version: a.version,
  ...(a.build_tag ? { build_tag: a.build_tag } : {}), ...(a.audience ? { audience: a.audience } : {}),
  ...(a.customer_name ? { customer_name: a.customer_name } : {}), ...(a.tpid ? { tpid: a.tpid } : {}),
  destination: destinationOf(a),
});

/** What the workshop page shows of a file, so its owner can download it again after the connector's short-lived link has expired. */
export const workshopFile = (a: StoredArtifact): WorkshopFile => ({
  id: a.artifact_id, name: a.file_name, kind: a.kind, bytes: a.bytes, version: a.version, createdAt: a.created_at, ...(a.audience ? { audience: a.audience } : {}),
  ...(a.validation ? { validation: a.validation } : {}),
});

/** A file name as it would appear in a tracking email, without the build tag, the extension or punctuation, for matching. */
export const plainName = (s: string): string => s.toLowerCase().replace(TAG_IN, '').replace(/\.(pptx|zip|pdf|docx|mp4)$/i, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** What find_artifacts searches a person's files by: a build tag, a file name, an account number or an organisation, of one kind or any, up to a limit. */
export type ArtifactSearch = { build_tag?: string; file_name?: string; tpid?: number; customer_name?: string; kind?: string; limit?: number };

/** Artifacts by build tag, by the name shown in a tracking email (with or without its tag), or by account. Latest version of each. */
export function searchArtifacts(items: StoredArtifact[], q: ArtifactSearch): StoredArtifact[] {
  const tag = q.build_tag ?? q.file_name?.match(TAG_IN)?.[0];
  const name = q.file_name ? plainName(q.file_name) : '';
  const customer = q.customer_name?.trim().toLowerCase();
  const hits = items.filter((a) => {
    if (a.superseded_by || (q.kind && a.kind !== q.kind)) return false;
    if (tag) return a.build_tag === tag;
    if (name && !plainName(a.file_name).includes(name)) return false;
    if (q.tpid && a.tpid !== q.tpid) return false;
    if (customer && !(a.customer_name ?? '').toLowerCase().includes(customer)) return false;
    return true;
  });
  return hits.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, q.limit ?? 10);
}
