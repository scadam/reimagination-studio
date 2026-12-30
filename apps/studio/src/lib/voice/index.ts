import { createHash } from 'node:crypto';
import { DefaultAzureCredential, type AccessToken } from '@azure/identity';
import { isRtl, type Locale } from '../i18n/locales';
import { shared } from '../shared';
import { store } from '../store';
import { pronounce } from './pronounce';

/*
 * Movie narration is spoken by an Azure AI Speech neural voice in the movie's language, over the music. The Studio signs in
 * to its Speech resource with its managed identity (Microsoft Entra; the resource's keys are switched off): STUDIO_SPEECH_ENDPOINT is the
 * resource's custom-domain endpoint and STUDIO_SPEECH_RESOURCE_ID its resource ID. Only the narration's words leave the Studio. A line is
 * spoken once and kept with what it belongs to (a workshop's lines with the workshop, so a new render reuses them).
 * STUDIO_VOICE=off switches the voice off.
 */

/** Raised when what a line sounds like changes (the voices, the format, the delivery), so lines are spoken again. */
const VOICE_VERSION = 1;
const FORMAT = 'audio-24khz-96kbitrate-mono-mp3';
/** The format is constant-bit-rate: its length in seconds is its size over this. */
const BYTES_PER_SECOND = 96_000 / 8;
/** The narration's own pace: a little brisker than reading aloud, as a film's voice-over is. */
const BASE_RATE = 1.04;
/** How much faster a line may be spoken to fit its moment. */
const MAX_RATE = 1.3;
const TOKEN_SCOPE = 'https://cognitiveservices.azure.com/.default';

/** Two neural voices a language, a woman's and a man's; a film keeps one voice throughout, chosen from its own ID. */
export const VOICES: Record<Locale, [string, string]> = {
  'en-GB': ['en-GB-SoniaNeural', 'en-GB-RyanNeural'],
  'en-US': ['en-US-AvaNeural', 'en-US-AndrewNeural'],
  'en-AU': ['en-AU-NatashaNeural', 'en-AU-WilliamNeural'],
  'de-DE': ['de-DE-KatjaNeural', 'de-DE-ConradNeural'],
  'es-ES': ['es-ES-ElviraNeural', 'es-ES-AlvaroNeural'],
  'fr-FR': ['fr-FR-DeniseNeural', 'fr-FR-HenriNeural'],
  'fr-CA': ['fr-CA-SylvieNeural', 'fr-CA-JeanNeural'],
  'it-IT': ['it-IT-ElsaNeural', 'it-IT-DiegoNeural'],
  'ja-JP': ['ja-JP-NanamiNeural', 'ja-JP-KeitaNeural'],
  'ko-KR': ['ko-KR-SunHiNeural', 'ko-KR-InJoonNeural'],
  'zh-CN': ['zh-CN-XiaoxiaoNeural', 'zh-CN-YunxiNeural'],
  'nl-NL': ['nl-NL-FennaNeural', 'nl-NL-MaartenNeural'],
  'he-IL': ['he-IL-HilaNeural', 'he-IL-AvriNeural'],
  'ar-AE': ['ar-AE-FatimaNeural', 'ar-AE-HamdanNeural'],
};
const isLocale = (x: string): x is Locale => Object.hasOwn(VOICES, x);

/** Whether this Studio can speak: its Speech resource is configured and the voice is not switched off. */
export function voiceAvailable(): boolean {
  return process.env.STUDIO_VOICE !== 'off' && Boolean(process.env.STUDIO_SPEECH_ENDPOINT?.trim() && process.env.STUDIO_SPEECH_RESOURCE_ID?.trim());
}

/** The film's voice: one of its language's two, the same every time for the same film. */
export function voiceFor(locale: string, seed: string): string {
  const pair = VOICES[isLocale(locale) ? locale : 'en-GB'];
  return pair[createHash('sha256').update(seed).digest()[0] % 2];
}

/** "From X to Y" between two figures, as each language says it when the line writes an arrow. */
const TO: Record<Locale, string> = {
  'en-GB': ' to ', 'en-US': ' to ', 'en-AU': ' to ', 'de-DE': ' auf ', 'es-ES': ' a ', 'fr-FR': ' à ', 'fr-CA': ' à ', 'it-IT': ' a ',
  'ja-JP': 'から', 'ko-KR': '에서 ', 'zh-CN': '到', 'nl-NL': ' tot ', 'he-IL': ' עד ', 'ar-AE': ' إلى ',
};
/** The line as it is spoken: no formatting marks, arrows and separators said as words, the spaces tidied. */
export function spokenText(text: string, locale: string): string {
  const to = TO[isLocale(locale) ? locale : 'en-GB'];
  // Hebrew and Arabic write the arrow from one figure to the next pointing left (←): it is said "to" as well.
  const arrows = isRtl(locale) ? /\s*(?:→|->|⟶|←|⟵)\s*/g : /\s*(?:→|->|⟶)\s*/g;
  return text
    .replace(/\*\*|__|`/g, '')
    .replace(arrows, to)
    .replace(/\s*[·•|]\s*/g, ', ')
    .replace(/\s+[–—]\s+/g, ', ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
/**
 * The SSML for one line: its language, its voice, how fast it is spoken, and the names its voice would say wrongly said as they are said
 * (pronounce.ts). A line is kept under a hash of its SSML, so a line whose pronunciation changes is spoken again.
 */
export function ssml(text: string, locale: string, voice: string, rate: number): string {
  const pct = Math.round((rate - 1) * 100);
  const lang = isLocale(locale) ? locale : 'en-GB';
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}"><voice name="${xml(voice)}">`
    + `<prosody rate="${pct >= 0 ? '+' : ''}${pct}%">${pronounce(xml(text), lang)}</prosody></voice></speak>`;
}

// ---------------------------------------------------------------------------------------------------------------
// Speaking a line

const tokens = shared('voice-token', () => ({ credential: undefined as DefaultAzureCredential | undefined, token: undefined as AccessToken | undefined }));
async function bearer(): Promise<string> {
  const t = tokens;
  if (!t.token || t.token.expiresOnTimestamp - Date.now() < 5 * 60_000) {
    t.credential ??= new DefaultAzureCredential();
    const got = await t.credential.getToken(TOKEN_SCOPE);
    if (!got) throw new Error('No Microsoft Entra token for the Speech resource.');
    t.token = got;
  }
  return `Bearer aad#${process.env.STUDIO_SPEECH_RESOURCE_ID!.trim()}#${t.token.token}`;
}

/** A few lines are spoken at a time: the Speech resource answers each in about a second. */
const gate = shared('voice-gate', () => ({ active: 0, queue: [] as (() => void)[] }));
async function turn<T>(work: () => Promise<T>): Promise<T> {
  while (gate.active >= 4) await new Promise<void>((resolve) => gate.queue.push(resolve));
  gate.active++;
  try { return await work(); } finally { gate.active--; gate.queue.shift()?.(); }
}

/** A spoken line: its MP3 audio, how long it lasts in seconds, and the voice and rate it was spoken with. */
export type Spoken = { audio: Buffer; seconds: number; voice: string; rate: number; mime: 'audio/mpeg' };
/** For the tests: what speaks a line instead of the Speech resource. */
let speaker: ((body: string, voice: string) => Promise<Buffer>) | undefined;
/** For the tests: lines are spoken by the function given rather than the Speech resource (undefined puts the resource back). */
export function setSpeaker(f: typeof speaker): void { speaker = f; }

async function synthesise(body: string): Promise<Buffer> {
  const endpoint = process.env.STUDIO_SPEECH_ENDPOINT!.trim().replace(/\/+$/, '');
  for (let attempt = 1; ; attempt++) {
    let r: Response;
    try {
      r = await fetch(`${endpoint}/tts/cognitiveservices/v1`, {
        method: 'POST',
        headers: { Authorization: await bearer(), 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': FORMAT, 'User-Agent': 'reimagination-studio' },
        body, signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      // A connection dropped on the way (a reset, a timeout) is tried again, as a busy answer is.
      if (attempt >= 3) throw new Error(`The voice could not be made (${(error as Error).message.slice(0, 120)}).`);
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
      continue;
    }
    if (r.ok) return Buffer.from(await r.arrayBuffer());
    if (r.status === 401) tokens.token = undefined;
    if (attempt >= 3 || ![401, 429, 500, 502, 503, 504].includes(r.status)) throw new Error(`The voice could not be made (Speech answered ${r.status}).`);
    await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
  }
}

/** One line spoken (or the one kept from before): MP3 audio and how long it lasts. */
export async function speak(text: string, locale: string, o: { voice: string; keep: string; rate?: number }): Promise<Spoken> {
  const rate = Math.round((o.rate ?? BASE_RATE) * 100) / 100;
  const body = ssml(spokenText(text, locale), locale, o.voice, rate);
  const key = `${o.keep}v${VOICE_VERSION}/${createHash('sha256').update(`${FORMAT}|${body}`).digest('hex').slice(0, 40)}.mp3`;
  const kept = store();
  let audio = await kept.getBytes(key).catch(() => {
    console.warn('[voice] Could not read cached narration; recording this line again.');
    return null;
  });
  if (!audio) {
    if (!speaker && !voiceAvailable()) throw new Error('The voice is not set up on this Studio.');
    audio = await turn(() => (speaker ? speaker(body, o.voice) : synthesise(body)));
    await kept.putBytes(key, audio, 'audio/mpeg').catch(() => console.warn('[voice] Could not cache this narration line.'));
  }
  return { audio, seconds: audio.length / BYTES_PER_SECOND, voice: o.voice, rate, mime: 'audio/mpeg' };
}

// ---------------------------------------------------------------------------------------------------------------
// A film's narration, spoken at its moments

/** A line of a film's narration and the moment it starts, in seconds. */
export type VoiceLine = { at: number; text: string };
/** A line placed on the film: when it starts and how long it lasts, in seconds, with its audio and its words. */
export type Placed = { at: number; seconds: number; audio: Buffer; text: string };

/**
 * The narration spoken at its moments: each line from its own moment, a little faster when it would run into the next line's, and never over
 * the line before (a line too long for its moment starts when the one before ends). Lines that would start after the film has ended are left
 * out. The film's voice comes from `seed`, unless it is given (a film voiced again keeps the voice it had); its lines are kept as `keep` says.
 * `rate` is the narrator's own pace (the film's style), BASE_RATE unless given.
 */
export async function voiceTrack(lines: VoiceLine[], end: number, locale: string, seed: string, keep: string, o: { voice?: string; rate?: number } = {}): Promise<{ voice: string; placed: Placed[] }> {
  const voice = o.voice && VOICES[isLocale(locale) ? locale : 'en-GB'].includes(o.voice) ? o.voice : voiceFor(locale, seed);
  const base = Math.min(MAX_RATE, Math.max(0.8, o.rate ?? BASE_RATE));
  const sorted = lines.filter((l) => l.text.trim()).sort((a, b) => a.at - b.at);
  const spoken = await Promise.all(sorted.map(async (l, i) => {
    const next = i + 1 < sorted.length ? sorted[i + 1].at : end;
    const room = next - l.at - 0.3;
    let s = await speak(l.text, locale, { voice, keep, rate: base });
    if (s.seconds > room && room > 0.8) s = await speak(l.text, locale, { voice, keep, rate: Math.min(MAX_RATE, base * (s.seconds / room)) });
    return s;
  }));
  const placed: Placed[] = [];
  let free = 0;
  sorted.forEach((l, i) => {
    const at = Math.max(l.at + 0.15, free);
    if (at >= end - 0.5) return;
    placed.push({ at: Math.round(at * 1000) / 1000, seconds: spoken[i].seconds, audio: spoken[i].audio, text: l.text });
    free = at + spoken[i].seconds + 0.2;
  });
  return { voice, placed };
}
