import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { speechLocales, speechToText } from './transcribe';

vi.mock('@azure/identity', () => ({
  DefaultAzureCredential: class { async getToken() { return { token: 'entra-token', expiresOnTimestamp: Date.now() + 3_600_000 }; } },
}));

/** A stand-in for the Speech resource: it keeps each request it is sent and answers as `answer` says. */
const requests: { url?: string; auth?: string; type?: string; body: string }[] = [];
let answer: (auth: string) => { status: number; json: unknown } = () => ({ status: 500, json: {} });
const server = createServer((req: IncomingMessage, res: ServerResponse) => {
  const chunks: Buffer[] = [];
  req.on('data', (c: Buffer) => chunks.push(c));
  req.on('end', () => {
    requests.push({ url: req.url, auth: req.headers.authorization, type: req.headers['content-type'], body: Buffer.concat(chunks).toString('utf8') });
    const { status, json } = answer(req.headers.authorization ?? '');
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(json));
  });
});
let dir: string;
let sound: string;

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  vi.stubEnv('STUDIO_SPEECH_ENDPOINT', `http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  vi.stubEnv('STUDIO_SPEECH_RESOURCE_ID', '/subscriptions/s/resourceGroups/g/providers/Microsoft.CognitiveServices/accounts/speech');
  dir = await mkdtemp(path.join(os.tmpdir(), 'studio-transcribe-'));
  sound = path.join(dir, 'sound.ogg');
  await writeFile(sound, 'OggS sound');
});

afterAll(async () => {
  server.close();
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

const phrases = [
  { speaker: 3, offsetMilliseconds: 0, text: 'Good afternoon.' },
  { speaker: 0, offsetMilliseconds: 2400, text: 'Invoices wait a week.' },
  { speaker: 3, offsetMilliseconds: 900, text: 'How can I help?' },
  { speaker: 3, offsetMilliseconds: 5100, text: 'Why a week?' },
];

describe('Speech fast transcription', () => {
  it('sends the sound and the languages, signed in with Microsoft Entra, and labels the speakers in the order they speak', async () => {
    answer = () => ({ status: 200, json: { durationMilliseconds: 6000, phrases } });
    const text = await speechToText(sound, speechLocales('de-DE', 'de-AT'));
    const [sent] = requests.splice(0);
    expect(sent.url).toBe('/speechtotext/transcriptions:transcribe?api-version=2025-10-15');
    expect(sent.auth).toBe('Bearer entra-token');
    expect(sent.type).toMatch(/^multipart\/form-data; boundary=/);
    expect(sent.body).toContain('Content-Disposition: form-data; name="definition"\r\n\r\n{"locales":["de-DE","en-US"],"diarization":{"enabled":true,"maxSpeakers":10}}\r\n');
    expect(sent.body).toContain('Content-Disposition: form-data; name="audio"; filename="sound.ogg"\r\nContent-Type: audio/ogg\r\n\r\nOggS sound\r\n');
    expect(text).toBe('Speaker 1: Good afternoon. How can I help?\n\nSpeaker 2: Invoices wait a week.\n\nSpeaker 1: Why a week?');
  });

  it('signs in with the token in the voice’s aad# form when Speech refuses it as it is', async () => {
    answer = (auth) => (auth.startsWith('Bearer aad#') ? { status: 200, json: { phrases: phrases.slice(0, 1) } } : { status: 401, json: { error: { code: '401' } } });
    expect(await speechToText(sound, ['en-GB'])).toBe('Speaker 1: Good afternoon.');
    expect(requests.splice(0).map((r) => r.auth)).toEqual(['Bearer entra-token', 'Bearer aad#/subscriptions/s/resourceGroups/g/providers/Microsoft.CognitiveServices/accounts/speech#entra-token']);
  });
});
