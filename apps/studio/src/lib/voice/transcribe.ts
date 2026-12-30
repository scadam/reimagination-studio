import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { DefaultAzureCredential, type AccessToken } from '@azure/identity';
import { MEDIA_LIMITS } from '../extract/media';
import { ffmpegPath, ffprobePath, fileArg, lastWords, runTool } from '../production/binaries';
import { shared } from '../shared';

/*
 * Recordings as evidence. ffmpeg takes the sound out of a recording as mono 16 kHz Opus (two hours come to under 30 MB), and Azure AI
 * Speech fast transcription turns it into text in one request, telling the speakers apart
 * (https://learn.microsoft.com/azure/ai-services/speech-service/fast-transcription-create). The Studio signs in to the Speech resource
 * that speaks the films' narration (lib/voice) with its managed identity: STUDIO_SPEECH_ENDPOINT is its custom-domain endpoint and
 * STUDIO_SPEECH_RESOURCE_ID its resource ID. Only the sound leaves the Studio, and fast transcription keeps neither the sound nor the
 * text once it has answered. The caller deletes the recording and the sound (lib/evidence.ts).
 */

const API = '/speechtotext/transcriptions:transcribe?api-version=2025-10-15';
const TOKEN_SCOPE = 'https://cognitiveservices.azure.com/.default';
/** Speakers told apart in one recording at most (Speech takes 2 to 35): more than a workshop usually has. */
const MAX_SPEAKERS = 10;
/** How long Speech may take over one answer, and the most of an answer read (two hours, with every word's timing, is a few MB). */
const ANSWER_MS = 10 * 60_000;
const ANSWER_BYTES = 64 * 1024 * 1024;

/** Why a recording has no transcript: it has no sound, Speech heard no words in it, or it is not audio or video after all. */
export const NO_SPEECH = (name: string) => `No speech could be read from ${name}.`;
const TOO_LONG = (name: string) => `${name} is longer than ${MEDIA_LIMITS.seconds / 3600} hours. Add a shorter recording.`;
const FAILED = 'The recording could not be turned into text. Try again later.';

/** What a recording said, as text with its speakers labelled, and how long it runs in seconds. */
export type Transcript = { text: string; seconds: number };
/** How to read a recording: its name, for messages, and the languages to listen for, the person's own first. */
export type TranscribeOptions = { name: string; locales: string[] };

/** For the tests: what reads a recording instead of ffmpeg and the Speech resource. */
let transcriber: ((file: string, o: TranscribeOptions) => Promise<Transcript>) | undefined;
/** For the tests: recordings are read by the function given rather than by ffmpeg and Speech (undefined puts them back). */
export function setTranscriber(f: typeof transcriber): void { transcriber = f; }

/** Whether this Studio can turn recordings into text: its Speech resource is configured and ffmpeg is installed. */
export function transcriptionAvailable(): boolean {
  if (transcriber) return true;
  return Boolean(process.env.STUDIO_SPEECH_ENDPOINT?.trim() && process.env.STUDIO_SPEECH_RESOURCE_ID?.trim() && ffmpegPath() && ffprobePath());
}

/** The languages Speech listens for: those given, in order, then English; one locale a language, as language identification asks. */
export function speechLocales(...wanted: (string | undefined)[]): string[] {
  const out: string[] = [];
  for (const l of [...wanted, 'en-US']) if (l && !out.some((o) => o.split('-')[0] === l.split('-')[0])) out.push(l);
  return out;
}

/**
 * A recording's words. Its sound is taken out beside it, in the same folder (which the caller deletes), and sent to Speech. A recording
 * of more than two hours is refused: before its sound is taken out when it says how long it is, and after otherwise.
 */
export async function transcribe(file: string, o: TranscribeOptions): Promise<Transcript> {
  if (transcriber) return transcriber(file, o);
  const probed = await probe(file);
  if (!probed.sound) throw new Error(NO_SPEECH(o.name));
  if (probed.seconds > MEDIA_LIMITS.seconds) throw new Error(TOO_LONG(o.name));
  const sound = path.join(path.dirname(file), 'sound.ogg');
  const made = await runTool(ffmpegPath()!, [
    '-nostdin', '-v', 'error', '-y', '-i', fileArg(file), '-map', '0:a:0', '-ac', '1', '-ar', '16000',
    '-t', String(MEDIA_LIMITS.seconds + 1), '-c:a', 'libopus', '-b:a', '32k', fileArg(sound),
  ], { timeoutMs: 20 * 60_000 });
  if (made.code !== 0) {
    console.error('[transcribe] ffmpeg failed:', lastWords(made.stderr));
    throw new Error(NO_SPEECH(o.name));
  }
  const seconds = probed.seconds || (await probe(sound)).seconds;
  if (seconds > MEDIA_LIMITS.seconds) throw new Error(TOO_LONG(o.name));
  const text = await speechToText(sound, o.locales);
  if (!text) throw new Error(NO_SPEECH(o.name));
  return { text, seconds };
}

/** How long a recording runs in seconds (0 when it does not say) and whether it has sound; a file ffprobe cannot open has none. */
async function probe(file: string): Promise<{ seconds: number; sound: boolean }> {
  const r = await runTool(ffprobePath()!, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', fileArg(file)], { timeoutMs: 60_000 });
  try {
    const info = JSON.parse(r.stdout.toString('utf8')) as { format?: { duration?: string }; streams?: { codec_type?: string }[] };
    return { seconds: Number(info.format?.duration) || 0, sound: r.code === 0 && Boolean(info.streams?.some((s) => s.codec_type === 'audio')) };
  } catch {
    return { seconds: 0, sound: false };
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Speech fast transcription

const tokens = shared('transcribe-token', () => ({ credential: undefined as DefaultAzureCredential | undefined, token: undefined as AccessToken | undefined, aad: false }));
/**
 * The Speech resource's Authorization header: the managed identity's Microsoft Entra token, as fast transcription takes it on a custom
 * domain. After a refusal the other form is tried, aad#<resource ID>#<token>, which the films' voice uses.
 */
async function authorization(): Promise<string> {
  if (!tokens.token || tokens.token.expiresOnTimestamp - Date.now() < 5 * 60_000) {
    tokens.credential ??= new DefaultAzureCredential();
    const got = await tokens.credential.getToken(TOKEN_SCOPE);
    if (!got) throw new Error('No Microsoft Entra token for the Speech resource.');
    tokens.token = got;
  }
  return tokens.aad ? `Bearer aad#${process.env.STUDIO_SPEECH_RESOURCE_ID?.trim()}#${tokens.token.token}` : `Bearer ${tokens.token.token}`;
}

type Phrase = { speaker?: number; text?: string; offsetMilliseconds?: number; locale?: string };
type Answer = { status: number; body: Buffer; retryAfter?: number };

/** One request: the definition and the sound as a multipart form, the sound streamed from its file rather than read into memory. */
async function send(url: URL, authorization: string, definition: string, audio: string): Promise<Answer> {
  const boundary = `studio-${randomBytes(12).toString('hex')}`;
  const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="definition"\r\n\r\n${definition}\r\n`
    + `--${boundary}\r\nContent-Disposition: form-data; name="audio"; filename="sound.ogg"\r\nContent-Type: audio/ogg\r\n\r\n`);
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  const request = (url.protocol === 'http:' ? http.request : https.request)(url, {
    method: 'POST',
    signal: AbortSignal.timeout(ANSWER_MS),
    headers: {
      Authorization: authorization, 'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'Content-Length': head.length + (await stat(audio)).size + tail.length, 'User-Agent': 'reimagination-studio',
    },
  });
  const answered = new Promise<Answer>((resolve, reject) => {
    request.on('error', reject);
    request.on('response', (response) => {
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (b: Buffer) => {
        size += b.length;
        if (size > ANSWER_BYTES) response.destroy(new Error('The answer is too large.'));
        else chunks.push(b);
      });
      response.on('error', reject);
      response.on('end', () => resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks), retryAfter: Number(response.headers['retry-after']) || undefined }));
    });
  });
  // An answer that comes before the sound is all sent (a refusal) ends the sending; the answer is what counts.
  const sent = pipeline(async function* () { yield head; yield* createReadStream(audio); yield tail; }, request).catch(() => undefined);
  const answer = await answered;
  await sent;
  return answer;
}

/**
 * The sound's words from Speech fast transcription in one of the given languages, with the speakers told apart and labelled. A busy or
 * failing service, or one that cannot be reached, is tried three times in all. Empty when Speech heard no words.
 */
export async function speechToText(audio: string, locales: string[]): Promise<string> {
  const url = new URL(`${(process.env.STUDIO_SPEECH_ENDPOINT ?? '').trim().replace(/\/+$/, '')}${API}`);
  const definition = JSON.stringify({ locales, diarization: { enabled: true, maxSpeakers: MAX_SPEAKERS } });
  for (let attempt = 1; ; attempt++) {
    let answer: Answer | undefined;
    try {
      answer = await send(url, await authorization(), definition, audio);
    } catch (error) {
      console.error('[transcribe] Speech could not be reached:', (error as Error).message.slice(0, 200));
    }
    if (answer?.status === 200) {
      try {
        const heard = JSON.parse(answer.body.toString('utf8')) as { phrases?: Phrase[]; combinedPhrases?: { text?: string }[] };
        return heard.phrases?.length ? transcriptText(heard.phrases) : (heard.combinedPhrases ?? []).map((c) => c.text?.trim()).filter(Boolean).join('\n\n');
      } catch {
        throw new Error(FAILED);
      }
    }
    if (answer) {
      const said = answer.body.toString('utf8').slice(0, 400);
      console.error(`[transcribe] Speech answered ${answer.status}:`, said);
      if (/EmptyAudioFile|NoLanguageIdentified/.test(said)) return '';
      if (answer.status === 401) { tokens.token = undefined; tokens.aad = !tokens.aad; }
      if (![401, 408, 429, 500, 502, 503, 504].includes(answer.status)) throw new Error(FAILED);
    }
    if (attempt >= 3) throw new Error(FAILED);
    // A refused sign-in is tried again at once in the other form; a busy or failing service after a pause.
    const pause = answer?.status === 401 ? 0 : Math.min(30, answer?.retryAfter ?? 2 * attempt);
    await new Promise((resolve) => setTimeout(resolve, pause * 1000));
  }
}

/** Speech's phrases as a transcript: a paragraph a turn, each speaker numbered in the order they first speak ("Speaker 1: …"). */
function transcriptText(phrases: Phrase[]): string {
  const numbers = new Map<number, number>();
  const turns: { who?: number; text: string }[] = [];
  for (const p of [...phrases].sort((a, b) => (a.offsetMilliseconds ?? 0) - (b.offsetMilliseconds ?? 0))) {
    const text = p.text?.trim();
    if (!text) continue;
    if (typeof p.speaker === 'number' && !numbers.has(p.speaker)) numbers.set(p.speaker, numbers.size + 1);
    const who = typeof p.speaker === 'number' ? numbers.get(p.speaker) : undefined;
    const last = turns[turns.length - 1];
    // Chinese and Japanese are written without spaces between sentences.
    if (last && last.who === who) last.text += `${/^(ja|zh)/i.test(p.locale ?? '') ? '' : ' '}${text}`;
    else turns.push({ who, text });
  }
  return turns.map((t) => (t.who ? `Speaker ${t.who}: ${t.text}` : t.text)).join('\n\n');
}
