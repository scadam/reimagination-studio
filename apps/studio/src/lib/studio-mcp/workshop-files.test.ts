import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FOUND } from '../export/scenario';
import { CONTACTS_REMOVED_HEADER, readContactsRemoved } from '../deck/contacts-note';
import { deckBasis } from '../deck/basis';
import { deckText } from '../deck/package';
import type { StoredArtifact } from './artifacts';
import { prepareEnvironment, userOf } from './testing';

// The workshop page lists the files Cowork made for a workshop, so their owner can download them again after the connector's link expired.
prepareEnvironment();

type Person = Awaited<ReturnType<typeof userOf>>;
let signedIn: Person | null = null;
vi.mock('../identity/session', async (original) => {
  const real = await original<typeof import('../identity/session')>();
  return { ...real, requireUser: async () => { if (!signedIn) throw new real.AccessError(401, 'no-session'); return signedIn; } };
});

const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
let owner: Person;
let other: Person;
let workshopId = '';
let deck1: StoredArtifact;
let deck2: StoredArtifact;
let plugin: StoredArtifact;
let elsewhere: StoredArtifact;

beforeAll(async () => {
  owner = await userOf('files-owner');
  other = await userOf('files-other');
  const { createCustomerProcess, createWorkshop } = await import('../data');
  const { process } = await createCustomerProcess(owner, 'Fabrikam (files test)', 'Claims triage');
  workshopId = (await createWorkshop(owner, process.id, 'Working session')).id;
  const second = (await createWorkshop(owner, process.id, 'Another session')).id;
  const { addArtifact } = await import('./artifacts');
  const deck = { workshopId, kind: 'presentation' as const, fileName: 'Fabrikam - Working session - Customer pre-read (RS-AAAAAA).pptx', mime: PPTX, buildTag: 'RS-AAAAAA', audience: 'customer' as const };
  deck1 = await addArtifact(owner, { ...deck, bytes: Buffer.from('deck version 1') });
  deck2 = await addArtifact(owner, { ...deck, bytes: Buffer.from('deck version 2'), version: 2, supersedes: deck1.artifact_id });
  plugin = await addArtifact(owner, { workshopId, kind: 'cowork_plugin', fileName: 'fabrikam-claims-1.0.0 (RS-BBBBBB).zip', mime: 'application/zip', bytes: Buffer.from('plugin'), buildTag: 'RS-BBBBBB', audience: 'customer' });
  elsewhere = await addArtifact(owner, { workshopId: second, kind: 'presentation', fileName: 'Another.pptx', mime: PPTX, bytes: Buffer.from('another') });
}, 120_000);

const workshop = async () => (await import('@/app/api/workshops/[id]/route')).GET(new Request(`http://localhost/api/workshops/${workshopId}`), { params: Promise.resolve({ id: workshopId }) });
const file = async (fileId: string, id = workshopId) =>
  (await import('@/app/api/workshops/[id]/files/[fileId]/route')).GET(new Request(`http://localhost/api/workshops/${id}/files/${fileId}`), { params: Promise.resolve({ id, fileId }) });

describe('the files Cowork made for a workshop', () => {
  it('are listed with the workshop, the newest version of each', async () => {
    signedIn = owner;
    const res = await workshop();
    expect(res.status).toBe(200);
    const { files } = await res.json() as { files: { id: string }[] };
    expect(files.map((f) => f.id).sort()).toEqual([deck2.artifact_id, plugin.artifact_id].sort());
    expect(files.find((f) => f.id === deck2.artifact_id)).toEqual({
      id: deck2.artifact_id, name: deck2.file_name, kind: 'presentation', bytes: 14, version: 2, audience: 'customer', createdAt: deck2.created_at,
    });
  });

  it('download for their owner with their own name and type, and are never cached', async () => {
    signedIn = owner;
    const res = await file(deck2.artifact_id);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe(PPTX);
    expect(res.headers.get('content-disposition')).toBe(`attachment; filename="${deck2.file_name}"; filename*=UTF-8''${encodeURIComponent(deck2.file_name)}`);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe('deck version 2');
    // An earlier version is still the owner's to read by its ID, as the connector allows.
    expect(Buffer.from(await (await file(deck1.artifact_id)).arrayBuffer()).toString()).toBe('deck version 1');
    expect(Buffer.from(await (await file(plugin.artifact_id)).arrayBuffer()).toString()).toBe('plugin');
  });

  it('are found only under their own workshop, by a well-formed ID', async () => {
    signedIn = owner;
    expect((await file(elsewhere.artifact_id)).status).toBe(404);
    for (const id of ['art_1', '../mcp/artifacts.json', 'art_000000000000000000']) expect((await file(id)).status, id).toBe(404);
    const missing = await file('art_000000000000000000');
    expect(await missing.json()).toEqual({ error: 'File not found.' });
  });

  it('are nobody else\'s to list or download, and need a signed-in person', async () => {
    signedIn = other;
    expect((await workshop()).status).toBe(404);
    expect((await file(deck2.artifact_id)).status).toBe(404);
    signedIn = null;
    expect((await file(deck2.artifact_id)).status).toBe(401);
  });
});

describe('a deck for the customer from the Downloads tab', () => {
  const deck = async () => (await import('@/app/api/workshops/[id]/deck/route'))
    .GET(new Request(`http://localhost/api/workshops/${workshopId}/deck?style=customer_pre_read&variant=customer`), { params: Promise.resolve({ id: workshopId }) });
  /** The analysed sample, with the first quote of its story as a model may have kept it. */
  const withQuote = async (quote: string) => {
    const { updateWorkshop } = await import('../data');
    const { adventureStory, adventureWorks } = await import('../deck/workshop.fixture');
    const sample = adventureWorks().workshop;
    const story = adventureStory(sample);
    await updateWorkshop(owner, workshopId, (w) => {
      Object.assign(w, {
        analysedAt: sample.analysedAt, summary: sample.summary, asIs: sample.asIs, toBe: sample.toBe, case: sample.case, suggestions: sample.suggestions,
        deck: { ...story, heard: story.heard.map((h, i) => (i === 0 ? { ...h, quote } : h)) },
      });
      w.deck!.basis = deckBasis(w, story.locale);
    });
  };

  it('withholds a pre-read when the saved story predates the current analysis', async () => {
    signedIn = owner;
    await withQuote('The first hour is spent assigning work.');
    const { updateWorkshop } = await import('../data');
    await updateWorkshop(owner, workshopId, (w) => { w.analysedAt = '2026-12-17T11:00:00Z'; });
    const res = await deck();
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'The workshop has changed since this demo was designed.' });
  });

  it('leaves out an email address or telephone number and says where, rather than refusing a deck nobody can fix by hand', async () => {
    signedIn = owner;
    await withQuote('Send it to jo.bloggs@contoso.com or ring +44 20 7946 0000');
    const res = await deck();
    expect(res.status).toBe(200);
    const removed = readContactsRemoved(res.headers.get(CONTACTS_REMOVED_HEADER));
    expect(removed).toEqual({ emails: 1, phones: 1, slides: [expect.any(Number)] });
    const text = await deckText(Buffer.from(await res.arrayBuffer()));
    expect(text).toContain('Send it to [email address] or ring [telephone number]');
    expect(text).not.toMatch(/jo\.bloggs|7946/);
  });

  it('still refuses an account identifier, naming the slide it is on', async () => {
    signedIn = owner;
    await withQuote('Opportunity 7-ABCDEFGHIJ pays for it');
    const res = await deck();
    expect(res.status).toBe(400);
    expect((await res.json() as { error: string }).error)
      .toMatch(new RegExp(`^The customer deck contains ${FOUND.opportunity} \\(slide \\d+, "WHAT WE HEARD"\\)\\. Find it under the same heading in the facilitator's copy or the executive deck, `));
  });
});
