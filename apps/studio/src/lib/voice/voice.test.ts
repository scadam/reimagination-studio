import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

let dir: string;
let voice: typeof import('./index');
let store: typeof import('../store');

/** A stand-in for the Speech resource: 0.4 seconds a word at the normal pace, faster as the SSML asks, in the format's 12,000 bytes a second. */
const asked: { text: string; pct: number; voice: string }[] = [];
async function fakeSpeaker(body: string, name: string): Promise<Buffer> {
  const [, pct, text] = body.match(/rate="([+-]?\d+)%">([^<]*)</)!;
  asked.push({ text, pct: Number(pct), voice: name });
  const seconds = (text.split(/\s+/).filter(Boolean).length * 0.4) / (1 + Number(pct) / 100);
  return Buffer.alloc(Math.round(seconds * 12_000));
}

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'studio-voice-'));
  vi.stubEnv('STUDIO_DATA_DIR', dir);
  vi.stubEnv('STUDIO_STORAGE_ACCOUNT', '');
  voice = await import('./index');
  store = await import('../store');
});

afterAll(async () => {
  voice.setSpeaker(undefined);
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

beforeEach(() => {
  asked.length = 0;
  voice.setSpeaker(fakeSpeaker);
});

describe('what is said, and by whom', () => {
  it('keeps one voice for a film, from its language\'s pair, and falls back to British English', () => {
    const v = voice.voiceFor('de-DE', 'film-1');
    expect(voice.VOICES['de-DE']).toContain(v);
    expect(voice.voiceFor('de-DE', 'film-1')).toBe(v);
    expect(voice.VOICES['en-GB']).toContain(voice.voiceFor('pt-BR', 'film-1'));
    const both = new Set(Array.from({ length: 40 }, (_, i) => voice.voiceFor('en-GB', `film-${i}`)));
    expect(both).toEqual(new Set(voice.VOICES['en-GB']));
  });

  it('says arrows, separators and dashes as words, and drops formatting and links', () => {
    expect(voice.spokenText('**Cut** the close → 3 days · fewer errors — done https://example.com/x', 'en-GB')).toBe('Cut the close to 3 days, fewer errors, done');
    expect(voice.spokenText('80 % → 95 %', 'fr-FR')).toBe('80 % à 95 %');
    expect(voice.spokenText('3 Tage -> 1 Tag', 'de-DE')).toBe('3 Tage auf 1 Tag');
    expect(voice.spokenText('61% ← 82%', 'he-IL')).toBe('61% עד 82%');
    expect(voice.spokenText('3 أيام ← يوم واحد', 'ar-AE')).toBe('3 أيام إلى يوم واحد');
    expect(voice.spokenText('A ← B', 'en-GB')).toBe('A ← B');
  });

  it('writes SSML in the line\'s language at its pace, escaping what XML would misread', () => {
    const s = voice.ssml('Fish & chips <now>', 'en-GB', 'en-GB-RyanNeural', 1.04);
    expect(s).toContain('xml:lang="en-GB"');
    expect(s).toContain('<voice name="en-GB-RyanNeural">');
    expect(s).toContain('<prosody rate="+4%">Fish &amp; chips &lt;now&gt;</prosody>');
    expect(voice.ssml('Langsam.', 'de-DE', 'de-DE-KatjaNeural', 0.9)).toContain('rate="-10%"');
    expect(voice.ssml('Hi.', 'xx-XX', 'v', 1)).toContain('xml:lang="en-GB"');
  });

  it('says "Cowork" as "Co-work" in the languages whose voices would not, and leaves other words and languages as they are', () => {
    const said = (text: string, locale: string) => voice.ssml(text, locale, 'v', 1).replace(/^.*?<prosody[^>]*>|<\/prosody>.*$/g, '');
    expect(said('So they hand it to Cowork.', 'en-GB')).toBe('So they hand it to <phoneme alphabet="ipa" ph="ˈkəʊwɜːk">Cowork</phoneme>.');
    expect(said("Cowork's reply, then COWORK’s draft", 'en-GB'))
      .toBe('<phoneme alphabet="ipa" ph="ˈkəʊwɜːks">Cowork&apos;s</phoneme> reply, then <phoneme alphabet="ipa" ph="ˈkəʊwɜːks">COWORK’s</phoneme> draft');
    expect(said('Se lo encargan a Cowork.', 'es-ES')).toBe('Se lo encargan a <phoneme alphabet="ipa" ph="ˈkowoɾk">Cowork</phoneme>.');
    expect(said('担当者は Coworkに任せます。', 'ja-JP')).toBe('担当者は コワークに任せます。');
    expect(said('A coworker in coworking space asks Cowork.', 'en-US')).toBe('A coworker in coworking space asks Cowork.');
    expect(said('A coworker in coworking space.', 'en-GB')).toBe('A coworker in coworking space.');
    expect(said('Cowork liest die Aufträge.', 'de-DE')).toBe('Cowork liest die Aufträge.');
  });

  it('speaks only when the Speech resource is configured and the voice is not switched off', () => {
    vi.stubEnv('STUDIO_SPEECH_ENDPOINT', 'https://speech.example');
    vi.stubEnv('STUDIO_SPEECH_RESOURCE_ID', '');
    expect(voice.voiceAvailable()).toBe(false);
    vi.stubEnv('STUDIO_SPEECH_RESOURCE_ID', '/subscriptions/0/resourceGroups/rg/providers/Microsoft.CognitiveServices/accounts/speech');
    expect(voice.voiceAvailable()).toBe(true);
    vi.stubEnv('STUDIO_VOICE', 'off');
    expect(voice.voiceAvailable()).toBe(false);
    vi.stubEnv('STUDIO_VOICE', '');
    vi.stubEnv('STUDIO_SPEECH_ENDPOINT', '');
  });
});

describe('speaking a line', () => {
  const keep = 'u/p/w/w1/voice/';
  it('speaks a line once and keeps it in the folder it belongs to, telling how long it lasts', async () => {
    const a = await voice.speak('The pack goes out on day three.', 'en-GB', { voice: 'en-GB-SoniaNeural', keep });
    expect(a.mime).toBe('audio/mpeg');
    expect(a.seconds).toBeCloseTo((7 * 0.4) / 1.04, 3);
    expect(a.rate).toBe(1.04);
    const b = await voice.speak('The pack goes out on day three.', 'en-GB', { voice: 'en-GB-SoniaNeural', keep });
    expect(b.audio.equals(a.audio)).toBe(true);
    expect(asked).toHaveLength(1);
    expect(await store.store().list(keep)).toEqual([expect.stringMatching(/^u\/p\/w\/w1\/voice\/v1\/[0-9a-f]{40}\.mp3$/)]);
    // Another voice, or another pace, is another recording.
    await voice.speak('The pack goes out on day three.', 'en-GB', { voice: 'en-GB-RyanNeural', keep });
    await voice.speak('The pack goes out on day three.', 'en-GB', { voice: 'en-GB-SoniaNeural', keep, rate: 1.2 });
    expect(asked.map((x) => [x.voice, x.pct])).toEqual([['en-GB-SoniaNeural', 4], ['en-GB-RyanNeural', 4], ['en-GB-SoniaNeural', 20]]);
  });

  it('will not try to speak without a Speech resource', async () => {
    voice.setSpeaker(undefined);
    await expect(voice.speak('Nothing to say this with.', 'en-GB', { voice: 'en-GB-SoniaNeural', keep })).rejects.toThrow(/not set up/);
  });
});

describe('a film\'s narration at its moments', () => {
  it('starts each line at its moment, speeds up a line that would run on, never talks over itself and leaves out what comes too late', async () => {
    const lines = [
      { at: 5, text: 'Short line here.' },
      { at: 0, text: 'One two three four five.' },
      { at: 2, text: 'six seven eight nine ten eleven twelve thirteen fourteen fifteen' },
      { at: 4, text: '   ' },
      { at: 9.8, text: 'Too late to say.' },
    ];
    const { voice: who, placed } = await voice.voiceTrack(lines, 10, 'en-GB', 'film-7', 'u/p/w/w7/voice/');
    expect(who).toBe(voice.voiceFor('en-GB', 'film-7'));
    expect(placed.map((p) => p.text)).toEqual(['One two three four five.', 'six seven eight nine ten eleven twelve thirteen fourteen fifteen', 'Short line here.']);
    expect(placed[0].at).toBe(0.15);
    // Each of the first two lines is longer than the room before the next: the first is spoken a little faster to fit, the second as fast
    // as a line may be, and the third waits until the second has finished.
    expect(asked.filter((x) => x.text.startsWith('One')).map((x) => x.pct)).toEqual([4, 18]);
    expect(asked.filter((x) => x.text.startsWith('six')).map((x) => x.pct)).toEqual([4, 30]);
    expect(placed[0].seconds).toBeCloseTo(2 / 1.18, 2);
    expect(placed[1].seconds).toBeCloseTo(4 / 1.3, 2);
    expect(placed[1].at).toBe(2.15);
    expect(placed[2].at).toBeCloseTo(2.15 + 4 / 1.3 + 0.2, 2);
    expect(placed[2].at).toBeGreaterThan(5.15);
    for (let i = 1; i < placed.length; i++) expect(placed[i].at).toBeGreaterThanOrEqual(placed[i - 1].at + placed[i - 1].seconds);
  });

  it('keeps the voice a film had when it is voiced again, when that voice speaks the film\'s language', async () => {
    const lines = [{ at: 0, text: 'One line.' }];
    const own = voice.voiceFor('en-GB', 'film-8');
    const other = voice.VOICES['en-GB'].find((v) => v !== own)!;
    expect((await voice.voiceTrack(lines, 10, 'en-GB', 'film-8', 'u/p/w/w8/voice/', { voice: other })).voice).toBe(other);
    expect((await voice.voiceTrack(lines, 10, 'en-GB', 'film-8', 'u/p/w/w8/voice/', { voice: 'de-DE-KatjaNeural' })).voice).toBe(own);
  });

  it('speaks at the pace of the film\'s style, and speeds a line up from that pace when it would run on', async () => {
    const lines = [{ at: 0, text: 'one two three four five six seven' }, { at: 2.5, text: 'Then the next line.' }];
    await voice.voiceTrack(lines, 10, 'en-GB', 'film-9', 'u/p/w/w9/voice/', { rate: 1.1 });
    // Seven words take 2.55 seconds at the style's pace, in 2.2 seconds of room: spoken 1.27 times as fast, never faster than 1.3.
    expect(asked.filter((x) => x.text.startsWith('one')).map((x) => x.pct)).toEqual([10, 27]);
    expect(asked.filter((x) => x.text.startsWith('Then')).map((x) => x.pct)).toEqual([10]);
  });
});
