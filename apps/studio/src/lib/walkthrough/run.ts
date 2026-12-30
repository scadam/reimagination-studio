/**
 * A forged skill's example run, as the walkthrough reads it from the skill's examples/pack-model.json: the model of a run on the skill's
 * sample files, which the output kit builds into the files and the result card. Every field is optional and read with care, since skills
 * forged at different times carry different parts of it (the steps since the experience frame; how it was done, what to check and the
 * outputs made since round 5).
 */

/** The outputs a run can make, most important first: an answer in the chat, a message, a Word document, a PowerPoint deck, a workbook. */
export const RUN_OUTPUTS = ['answer', 'message', 'document', 'deck', 'workbook'] as const;
export type RunOutput = (typeof RUN_OUTPUTS)[number];

export type ExampleRun = {
  persona?: string;
  decider?: string;
  /** The work, in the person's words ("Monthly P&L variance pack"). */
  work?: string;
  /** The steps as the welcome card names them, with what each found and how. */
  steps: { name: string; detail?: string; result?: string }[];
  /** How it was done, step by step (page.how): what it read, found and did, and why, and what it left to the person. */
  how: { step: string; read: string[]; found?: string; did?: string; left?: string }[];
  /** What the person should check before using the output (page.check). */
  check: string[];
  /** What people did and do around the run (meta.people_steps). */
  people: string[];
  headline?: string;
  findings: { title: string; status?: string }[];
  /** The outputs made, most important first; the "What Cowork did" page and the result card are always made besides. */
  make: RunOutput[];
  answer?: { title?: string; text: string[] };
  message?: { channel: 'email' | 'teams'; to?: string; subject?: string; body: string[] };
  documentTitle?: string;
  workbookTitle?: string;
};

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});
const str = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : typeof v === 'number' ? String(v) : '');
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const strs = (v: unknown): string[] => arr(v).map(str).filter(Boolean);
/** The text without the citation marks the kit reads ("[S1]", "[S2, S3]"): the walkthrough says where a figure comes from in words. */
export const uncite = (s: string) => s.replace(/\s*\[S\d+(?:\s*[,;]\s*S\d+)*\]/g, '').replace(/\s+([.,;:])/g, '$1').trim();
const opt = (s: string) => (s ? uncite(s) : undefined);

/** The example run in a pack model (examples/pack-model.json, as text or parsed), or undefined when it is not one. */
export function readExampleRun(model: unknown): ExampleRun | undefined {
  let m: Json;
  try { m = obj(typeof model === 'string' ? JSON.parse(model) : model); } catch { return undefined; }
  const meta = obj(m.meta), page = obj(m.page), outputs = obj(m.outputs);
  if (!Object.keys(meta).length && !Object.keys(page).length) return undefined;
  const details = strs(meta.step_details), results = strs(meta.step_results);
  const sources = new Map(arr(m.sources).map(obj).map((s) => [str(s.id), str(s.title) || str(s.file)] as const).filter(([id, title]) => id && title));
  const make = strs(outputs.make).map((x) => x.toLowerCase()).filter((x): x is RunOutput => (RUN_OUTPUTS as readonly string[]).includes(x));
  // A model without outputs.make builds what every run built before it: the workbook, and the Word document or the PowerPoint deck.
  const kind = str(outputs.document_kind).toLowerCase();
  const made = make.length ? [...new Set(make)] : ['workbook', ['powerpoint', 'pptx', 'deck', 'slides'].includes(kind) ? 'deck' : 'document'] as RunOutput[];
  const answer = obj(outputs.answer), message = obj(outputs.message);
  return {
    persona: opt(str(meta.persona)), decider: opt(str(meta.decider)), work: opt(str(meta.work) || str(meta.pack_title)),
    steps: strs(meta.steps).map((name, i) => ({ name, ...(details[i] ? { detail: uncite(details[i]) } : {}), ...(results[i] ? { result: uncite(results[i]) } : {}) })),
    how: arr(page.how).map(obj).map((h) => ({
      step: str(h.step), read: strs(h.read).map((id) => sources.get(id) ?? id),
      ...(str(h.found) ? { found: uncite(str(h.found)) } : {}), ...(str(h.did) ? { did: uncite(str(h.did)) } : {}), ...(str(h.left) ? { left: uncite(str(h.left)) } : {}),
    })).filter((h) => h.step),
    check: strs(page.check).map(uncite),
    people: strs(meta.people_steps).map(uncite),
    headline: opt(str(m.headline)),
    findings: arr(m.findings).map(obj).map((f) => ({ title: uncite(str(f.title)), ...(str(f.status) ? { status: str(f.status) } : {}) })).filter((f) => f.title),
    make: made,
    ...(made.includes('answer') && strs(answer.text).length ? { answer: { ...(str(answer.title) ? { title: str(answer.title) } : {}), text: strs(answer.text).map(uncite) } } : {}),
    ...(made.includes('message') && Object.keys(message).length ? {
      message: {
        channel: str(message.channel).toLowerCase() === 'teams' ? 'teams' : 'email', ...(str(message.to) ? { to: str(message.to) } : {}),
        ...(str(message.subject) ? { subject: str(message.subject) } : {}), body: strs(message.body).map(uncite),
      },
    } : {}),
    ...(str(obj(m.doc).title) ? { documentTitle: str(obj(m.doc).title) } : {}),
    ...(str(obj(m.register).title) ? { workbookTitle: str(obj(m.register).title) } : {}),
  };
}
