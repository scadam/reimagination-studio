import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../identity/session';
import { prepareDeck, productionNeeds } from './index';

// The design is current and the slides' words are not: the deck needs both the slides and the film, from stand-ins that say when they run.
const run = vi.hoisted(() => ({ order: [] as string[], slides: undefined as undefined | { done: () => void; fail: (e: Error) => void } }));

vi.mock('../data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data')>()),
  readSettings: async () => ({}),
  getWorkshop: async () => ({ id: 'w_production1', analysedAt: '2026-12-01T00:00:00Z', demoKit: { media: { seconds: 70 } } }),
}));
vi.mock('../kit/basis', async (importOriginal) => ({ ...(await importOriginal<typeof import('../kit/basis')>()), kitFresh: () => true }));
vi.mock('../deck/basis', async (importOriginal) => ({ ...(await importOriginal<typeof import('../deck/basis')>()), deckFresh: () => false }));
vi.mock('../deck/story', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../deck/story')>()),
  writeDeckStory: () => {
    run.order.push('slides');
    return new Promise<void>((resolve, reject) => { run.slides = { done: () => { run.order.push('slides written'); resolve(); }, fail: reject }; });
  },
}));
vi.mock('../film/render', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../film/render')>()),
  filmAvailable: () => ({ ok: true }),
  renderFilmVideo: async () => { run.order.push('film'); return Buffer.from('mp4'); },
  filmPart: async () => Buffer.from('poster'),
}));

const user = { ownerKey: 'tenant:dana', partition: 'p-dana', name: 'Dana', email: 'dana@contoso.com', local: false } as User;
const ctx = { report: () => undefined, say: (note: string) => { run.order.push(note); } };

beforeEach(() => { run.order.length = 0; run.slides = undefined; });

describe('everything a deck is made from', () => {
  it('does not require a plugin for a film, or produce a demo when the work belongs in Chat', () => {
    const w = { analysedAt: '2026-12-01', skills: [{ id: 'a', name: 'workbook', title: 'Workbook', target: 'app' as const, version: 1, updatedAt: '' }], suggestions: [] };
    expect(productionNeeds(w, 'full')).toContain('Cowork');
    expect(productionNeeds(w, 'video_deck')).toBeUndefined();
    const qualification = { route: 'chat' as const, reason: 'One question.', next: 'Use Chat with the open sheet.' };
    expect(productionNeeds({ ...w, qualification }, 'interactive')).toBe(qualification.next);
  });

  it('draws the film while the slides\' words are written, and waits for both', async () => {
    let ready = false;
    const made = prepareDeck(user, 'w_production1', { film: true }, ctx).finally(() => { ready = true; });
    await vi.waitFor(() => expect(run.order).toEqual(['slides', 'film']));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(ready).toBe(false);
    run.slides!.done();
    expect(await made).toMatchObject({ designed: false, film: { status: 'made', seconds: 70 }, video: Buffer.from('mp4') });
    expect(run.order).toEqual(['slides', 'film', 'slides written']);
  });

  it('keeps the slides\' default words when they cannot be written, and still has the film', async () => {
    const made = prepareDeck(user, 'w_production1', { film: true }, ctx);
    await vi.waitFor(() => expect(run.slides).toBeDefined());
    run.slides!.fail(new Error('The model stopped responding.'));
    expect((await made).film).toEqual({ status: 'made', seconds: 70 });
    expect(run.order).toContain('The slides keep their default words (The model stopped responding.)');
  });
});
