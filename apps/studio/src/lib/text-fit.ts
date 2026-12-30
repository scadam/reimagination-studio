/**
 * Text the Studio writes is never cut off mid-sentence. These helpers keep text within a length by whole sentences, and let a model be
 * asked to write over-long text again, shorter, before anything is dropped. Only the last resort for a single sentence far over its limit
 * shortens it inside the sentence, at a clause or word break, and even then without an ellipsis that pretends the rest is implied.
 */

const sentences = new Intl.Segmenter(undefined, { granularity: 'sentence' });

/** The ends of the text's sentences (character offsets), in order; Chinese and Japanese full stops count too. */
function sentenceEnds(text: string): number[] {
  return [...sentences.segment(text)].map((s) => s.index + s.segment.trimEnd().length).filter((end) => end > 0);
}

/** The text up to the end of each of its sentences, in order (the last is the whole text). */
export function sentencePrefixes(text: string): string[] {
  const t = text.trim();
  return [...new Set(sentenceEnds(t).map((end) => t.slice(0, end).trim()))].filter(Boolean);
}

/** The longest run of whole sentences from the start that fits in `max` characters; '' when the first sentence alone is longer. */
export function wholeSentences(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  let best = '';
  for (const end of sentenceEnds(t)) {
    if (end > max) break;
    best = t.slice(0, end);
  }
  return best.trim();
}

/** The longest run of whole sentences at the end of the text that fits in `max` characters (a closing summary, say); '' when none does. */
export function lastSentences(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  const starts = [0, ...sentenceEnds(t)].map((end) => t.slice(end).trimStart()).filter(Boolean);
  return starts.find((tail) => tail.length <= max) ?? '';
}

/** A single sentence shortened inside itself, at its last clause break, else its last word break, within `max` characters. */
function withinSentence(text: string, max: number): string {
  const head = text.slice(0, max + 1);
  const clause = Math.max(...[', ', '; ', ': ', ' – ', ' — ', ' (', ' - '].map((b) => head.lastIndexOf(b)));
  const cut = clause > max * 0.6 ? clause : head.lastIndexOf(' ');
  return (cut > max * 0.4 ? head.slice(0, cut) : text.slice(0, max)).replace(/[\s,;:–—(-]+$/u, '');
}

/**
 * Text kept within `max` characters without cutting a sentence: the text when it fits, else its leading whole sentences. When even the
 * first sentence is longer, sentences are kept whole up to `ceiling`; only one sentence longer than that is shortened inside itself.
 */
export function fitText(text: string, max: number, ceiling = Math.ceil(max * 1.5)): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return wholeSentences(t, max) || wholeSentences(t, Math.max(max, ceiling)) || withinSentence(t, Math.max(max, ceiling));
}

let refusing = 0;

/** Runs a synchronous parse with over-long text refused (the model is asked to write it again) rather than kept by whole sentences. */
export function refusingLongText<T>(on: boolean, parse: () => T): T {
  if (!on) return parse();
  refusing++;
  try { return parse(); } finally { refusing--; }
}

/** Whether the parse running now refuses over-long text. */
export const refusesLongText = () => refusing > 0;

/** The words a model reads when its text is too long; `isLongText` recognises them in a parse's issues. */
export const longTextMessage = (length: number, max: number) =>
  `${length} characters, over the ${max} allowed: write it again within ${max} characters, as complete sentences (text is never cut short, so say less rather than trimming the end)`;
/** Whether a message is longTextMessage's: a model tool counts these refusals, and after LONG_TEXT_TRIES keeps whole sentences instead. */
export const isLongText = (message: string) => /characters, over the \d+ allowed/.test(message);
