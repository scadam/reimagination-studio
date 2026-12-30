import { existsSync, mkdtempSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { afterEach, describe, expect, it } from 'vitest';
import { createCustomer, createProcess, createWorkshop, getWorkshop, keys, updateWorkshop } from './data';
import { addEvidence, addTranscript, evidenceBudget, fitEvidence, leading, MAX_WORKSHOP_BYTES, receiveMedia, shortenedNote, type EvidenceBundle, type MediaPart } from './evidence';
import { MEDIA_LIMITS } from './extract/media';
import { partitionOf, type User } from './identity/session';
import { getJob, type Job } from './jobs';
import { addStudioSection } from './share/export';
import { store } from './store';
import { setTranscriber } from './voice/transcribe';

// Real storage in a folder of its own, created on first use; no Speech resource.
process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-evidence-'));
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;
delete process.env.STUDIO_SPEECH_ENDPOINT;
delete process.env.STUDIO_SPEECH_RESOURCE_ID;

const lines = (name: string, count: number) => Array.from({ length: count }, (_, i) => `${name} line ${String(i + 1).padStart(4, '0')}`).join('\n');
const bundle = (...docs: [string, string][]): EvidenceBundle => {
  const documents = docs.map(([name, text]) => ({ id: `e_${name}`, name, note: '', status: 'read' as const, text }));
  return { documents, images: [], chars: documents.reduce((n, d) => n + d.text.length, 0) };
};

describe('the evidence a model reads in one run', () => {
  it('leaves room for the run in the window of the models colleagues use, and keeps a floor for small ones', () => {
    // Claude Sonnet 5.5 and GPT-6.1 Sol read close to a million tokens, as Claude Opus 5.5 does.
    expect(evidenceBudget(936_000)).toBe((936_000 - 160_000) * 3);
    expect(evidenceBudget(922_000)).toBeGreaterThan(2_000_000);
    expect(evidenceBudget(undefined)).toBe((1_000_000 - 160_000) * 3);
    expect(evidenceBudget(136_000)).toBe(120_000);
    // A reviewer's window also holds the package it reviews.
    expect(evidenceBudget(936_000, 200_000)).toBeLessThan(evidenceBudget(936_000));
  });

  it('is unchanged when it fits', () => {
    const b = bundle(['a.md', lines('a', 10)], ['b.csv', lines('b', 10)]);
    expect(fitEvidence(b, b.chars)).toEqual({ bundle: b, shortened: [] });
  });

  it('shares the budget fairly, keeps whole lines and says how much of a file is left out', () => {
    const small = lines('small', 20);
    const b = bundle(['big.xlsx', lines('big', 4000)], ['small.md', small], ['mid.pdf', lines('mid', 1500)]);
    const { bundle: fitted, shortened } = fitEvidence(b, 40_000);
    expect(shortened).toEqual(['big.xlsx', 'mid.pdf']);
    expect(fitted.chars).toBeLessThanOrEqual(40_000 + 2 * 250);
    // The small file is whole; the two large ones share the rest equally, each ending on a whole line with the note.
    const [big, kept, mid] = fitted.documents;
    expect(kept.text).toBe(small);
    for (const d of [big, mid]) {
      const [body, note] = d.text.split('\n[Shortened for this run: ');
      expect(body.split('\n').every((l) => /^(big|mid) line \d{4}$/.test(l))).toBe(true);
      expect(note).toMatch(/^the first [\d,]+ of its [\d,]+ characters are above\. The rest did not fit the model's window; never treat this part as the whole file\.]$/);
    }
    expect(Math.abs(big.text.length - mid.text.length)).toBeLessThan(200);
  });

  it('keeps the files a person attached whole first, and puts them first', () => {
    const b = bundle(['notes.md', lines('notes', 3000)], ['ledger.csv', lines('ledger', 600)], ['bank.csv', lines('bank', 600)]);
    const first = new Set(['e_bank.csv', 'e_ledger.csv']);
    const ordered = leading(b, first);
    expect(ordered.documents.map((d) => d.name)).toEqual(['ledger.csv', 'bank.csv', 'notes.md']);
    expect(b.documents.map((d) => d.name)).toEqual(['notes.md', 'ledger.csv', 'bank.csv']);
    const { bundle: fitted, shortened } = fitEvidence(ordered, 50_000, first);
    expect(shortened).toEqual(['notes.md']);
    expect(fitted.documents[0].text).toBe(b.documents[1].text);
    expect(fitted.documents[1].text).toBe(b.documents[2].text);
    expect(leading(b, new Set())).toBe(b);
  });

  it('tells the person which files were shortened, in a sentence', () => {
    expect(shortenedNote('grok-4.7', ['a.xlsx'])).toBe('The evidence is more than grok-4.7 reads in one run, so the opening part of a.xlsx is used. A model with a larger window (Settings) reads all of it.');
    expect(shortenedNote('grok-4.7', ['a.xlsx', 'b.pdf', 'c.md'])).toContain('the opening part of a.xlsx, b.pdf and c.md is used.');
  });
});

describe('a recording as evidence', () => {
  const person = (key: string): User => ({ ownerKey: key, partition: partitionOf(key), name: key, email: `${key}@contoso.com`, local: false });
  async function workshop(user: User) {
    const c = await createCustomer(user, 'Contoso Bank');
    return createWorkshop(user, (await createProcess(user, c.id, 'Claims triage')).id, 'Claims workshop');
  }
  /** A part of a recording as its request brings it, and whether anything read its body. */
  function part(bytes: number, fields: Partial<MediaPart>): MediaPart & { read: () => boolean } {
    let read = false;
    const body = new ReadableStream<Uint8Array>({ pull(controller) { read = true; controller.enqueue(new Uint8Array(bytes).fill(7)); controller.close(); } }, { highWaterMark: 0 });
    return { part: 0, length: bytes, body, ...fields, read: () => read };
  }
  async function settled(user: User, job: Job): Promise<Job> {
    for (let i = 0; i < 200; i++) {
      const now = await getJob(user, job.id);
      if (now && now.status !== 'queued' && now.status !== 'running') return now;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error('The run did not finish.');
  }
  const evidenceKeys = (user: User, id: string) => store().list(`${keys.workshopDir(user, id)}evidence/`);

  afterEach(() => setTranscriber(undefined));

  it('refuses a recording over the size limit before reading or storing any of it', async () => {
    setTranscriber(async () => ({ text: 'Never read.', seconds: 1 }));
    const user = person('tid:recording-large');
    const w = await workshop(user);
    const first = part(MEDIA_LIMITS.partBytes, { name: 'Workshop day.mp4', size: MEDIA_LIMITS.fileBytes + 1 });
    await expect(receiveMedia(user, w.id, first, 'en-GB')).rejects.toThrow('Workshop day.mp4 is larger than the 1 GB limit for audio and video.');
    expect(first.read()).toBe(false);
    expect(await evidenceKeys(user, w.id)).toEqual([]);
  });

  it('keeps only the transcript, under the recording’s name and type, deletes the recording, and reads one at a time', async () => {
    const user = person('tid:recording-read');
    const w = await workshop(user);
    const transcript = 'Speaker 1: Invoices wait a week for approval.\n\nSpeaker 2: Only Dana can approve them.';
    let file = '';
    let heard: string[] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    setTranscriber(async (f, o) => { file = f; heard = o.locales; await gate; return { text: transcript, seconds: 754.4 }; });
    const size = MEDIA_LIMITS.partBytes + 1000;
    const { upload } = await receiveMedia(user, w.id, part(MEDIA_LIMITS.partBytes, { name: 'Workshop 1.mp4', size }), 'de-DE') as { upload: string };
    const { job } = await receiveMedia(user, w.id, part(1000, { upload, part: 1 }), 'de-DE') as { job: Job };
    await expect(receiveMedia(user, w.id, part(10, { name: 'second.m4a', size: 10 }), 'de-DE')).rejects.toThrow('Add one recording at a time. Wait until the last one is turned into text.');
    await expect.poll(() => file).not.toBe('');
    expect((await stat(file)).size).toBe(size);
    expect(heard).toEqual(['de-DE', 'en-US']);
    release();
    expect(await settled(user, job)).toMatchObject({ status: 'done' });
    expect(existsSync(path.dirname(file))).toBe(false);
    const [e] = (await getWorkshop(user, w.id)).evidence;
    expect(e).toMatchObject({ name: 'Workshop 1.mp4', type: 'video/mp4', kind: 'transcript', status: 'read', seconds: 754, chars: transcript.length, images: 0 });
    expect(await evidenceKeys(user, w.id)).toEqual([keys.evidence(user, w.id, e.id, 'text.txt')]);
    expect((await store().getBytes(keys.evidence(user, w.id, e.id, 'text.txt')))?.toString('utf8')).toBe(transcript);
  });

  it('deletes the recording when it cannot be read, and adds nothing', async () => {
    const user = person('tid:recording-silent');
    const w = await workshop(user);
    let file = '';
    setTranscriber(async (f) => { file = f; throw new Error('No speech could be read from call.m4a.'); });
    const { job } = await receiveMedia(user, w.id, part(2048, { name: 'call.m4a', size: 2048 }), 'en-GB') as { job: Job };
    expect(await settled(user, job)).toMatchObject({ status: 'failed', error: 'No speech could be read from call.m4a.' });
    expect(file).not.toBe('');
    expect(existsSync(path.dirname(file))).toBe(false);
    expect((await getWorkshop(user, w.id)).evidence).toEqual([]);
    expect(await evidenceKeys(user, w.id)).toEqual([]);
  });

  it('refuses a file there is no room for, and stores none of it', async () => {
    const user = person('tid:evidence-full');
    const w = await workshop(user);
    const first = await addEvidence(user, w.id, 'notes.txt', Buffer.from('Invoices wait a week for approval.'));
    const before = await evidenceKeys(user, w.id);
    await updateWorkshop(user, w.id, (x) => { x.evidence[0].size = MAX_WORKSHOP_BYTES - 10; });
    await expect(addEvidence(user, w.id, 'more.txt', Buffer.from('Only Dana can approve them.'))).rejects.toThrow('150 MB evidence limit');
    expect(await evidenceKeys(user, w.id)).toEqual(before);
    expect((await getWorkshop(user, w.id)).evidence.map((e) => e.id)).toEqual([first.id]);
  });

  it('says so when this Studio cannot turn speech into text, before reading anything', async () => {
    const user = person('tid:recording-no-speech');
    const w = await workshop(user);
    const first = part(100, { name: 'interview.mp3', size: 100 });
    await expect(receiveMedia(user, w.id, first, 'en-GB')).rejects.toThrow('This Studio cannot turn audio or video into text. Add a transcript instead, such as a Teams .vtt file.');
    expect(first.read()).toBe(false);
  });

  it('goes into a workshop pack as its transcript, a text file', async () => {
    const user = person('tid:recording-pack');
    const w = await workshop(user);
    await addTranscript(user, w.id, 'Call.m4a', { text: 'Speaker 1: Hello.', seconds: 3 });
    const zip = new JSZip();
    await addStudioSection(zip, user, await getWorkshop(user, w.id));
    expect(await zip.file('evidence/01-Call.m4a.txt')?.async('string')).toBe('Speaker 1: Hello.');
    expect(JSON.parse(await zip.file('studio/workshop.json')!.async('string')).evidence).toEqual([{ name: 'Call.m4a.txt', note: '', file: 'evidence/01-Call.m4a.txt' }]);
  });
});
