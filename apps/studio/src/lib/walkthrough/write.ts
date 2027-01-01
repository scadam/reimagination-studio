import { normaliseCase } from '../case';
import { type Fmt, movement } from '../case/explain';
import { briefText } from '../brief';
import { defaultModel, listModels } from '../copilot/client';
import { runAgent, structuredTool, type Progress } from '../copilot/run';
import { getWorkshop, keys, now, readSettings, updateWorkshop } from '../data';
import { saved } from '../demo/script';
import { diagnosisText } from '../diagnosis';
import { isDemo } from '../env';
import { githubToken } from '../github';
import { tFor } from '../i18n/catalogs';
import { DEFAULT_LOCALE, languageInstruction, type Locale } from '../i18n/locales';
import type { T } from '../i18n/translate';
import type { User } from '../identity/session';
import { startJob } from '../jobs';
import { isPreWorkshop, type DemoDocument, type Settings, type SkillFile, type Walkthrough, type WalkthroughScene, type Workshop } from '../model';
import { getJson } from '../store';
import { walkthroughBasis } from './basis';
import { readExampleRun, type ExampleRun } from './run';
import { factsFor, fallbackScenes, LIMIT, MAX_SCENES, slotName, slots, tidyScenes, WalkthroughArgs, type WalkthroughFacts } from './scenes';

const SYSTEM = `You write the walkthrough somebody presents in a meeting about how a team works: a click-through of a live Copilot
Cowork demo, shown full screen one scene at a time, with what the presenter says over each scene. It explains the real example run of the
demo, not a mock-up: what the person asks, what Cowork reads (the demo's files: what each is, what it stands for in the organisation's world,
what Cowork takes from it, and the issue planted in one of them), what Cowork does step by step and why (the skill's own steps and its
example run), and what it makes and why that form (who uses it next). It also says how this meets the organisation's goal: the person and
their work today, what success looks like, why it matters to this organisation, and what to say next.

People worldwide read it, many in a second language. Write plain words in short sentences (15 words or fewer), one idea a sentence:
no jargon, no internal names, no hype, no exclamation marks, sentence case. Name people by their role. Be specific to this organisation and
this demo: use the files' names, the skills' steps, and the figures and words in the brief. Invent nothing: no figure, file, step,
output or result the brief does not give. Cowork helps one person with their own work: it makes the work possible, faster, better or
easier to trace, and the person stays in charge of every judgement; nothing is sent or changed without them. Say so where it matters.
The skill's example run was made on the skill's own made-up sample files: take its steps, its reasons and the outputs it makes, but
say what Cowork finds in the demo's files from the design (the steps' "shows" and "proves", and the planted issue).
Keep the planted issue and the answer out of the opening scenes and the ask, including titles and talk track. Give the audience a
chance to inspect the sample evidence before revealing what conflicts, the records behind it and the decision only a person can make.

Write the scenes listed under "The scenes to write", in that order, each with its kind, and its step number for the demo's steps:
- title: the point of the scene in plain words, at most ${LIMIT.title} characters (not a label such as "The ask").
- lead: one or two sentences under the title, at most ${LIMIT.lead} characters.
- items: what the screen shows, at most six: a title of a few words (at most ${LIMIT.item} characters), a sentence or two (text, at most
  ${LIMIT.text} characters), a short tag where it helps (at most ${LIMIT.tag} characters), and its kind.
  person: the two or three problems of today's work that hurt most (kind problem; tag: how firm the evidence is).
  goal: the measures of success (kind measure; text: today and the target).
  ask: the skill the ask starts (kind skill; tag: the skill's name). The prompt is shown exactly as designed, with its files: never
  rewrite it.
  reads: one item for each file the step uses, with file set to its exact file name (kind file): text says what it is and what Cowork
  takes from it; tag what it stands for in the organisation's world; note, on the file with the planted issue only, the issue as planted.
  does: the steps Cowork takes, in order (kind step): title the step as the person would say it; text what it does and why; tag what it
  reads; note what it leaves to the person, where it leaves something.
  gets: the outputs the run makes (kinds answer, message, document, deck, workbook, page), each with who uses it next and why that form;
  then the result card (kind card) with the first thing to check in its note. The lead says what the audience sees at that moment.
  matters: the headline measure it moves (kind measure; tag today and the target), the value the case models (kind value; say that it
  is modelled), and what stays with people (kind people).
  next: one question for the team (kind question) and the next step (kind next): Workshop 1 or a pilot, with who and what it measures.
- say: what the presenter says over the scene, one to three short sentences, at most ${LIMIT.say} characters.
Respond only by calling save_walkthrough once with every scene; if it answers with problems, fix exactly those and call it again.`;

/** A demo document's content in a few lines, for the model: its email's header, its sheets' columns and first rows, its opening blocks. */
function documentText(d: DemoDocument): string {
  const parts: string[] = [];
  if (d.mail) parts.push(`Email from ${d.mail.from} to ${d.mail.to}, subject "${d.mail.subject}".`);
  for (const s of d.sheets ?? []) parts.push(`Sheet "${s.name}" (${s.rows.length} rows): ${s.columns.join(' | ')}; first rows: ${s.rows.slice(0, 3).map((r) => r.join(' | ')).join(' / ')}`);
  for (const b of d.blocks ?? []) {
    if (b.kind === 'heading' || b.kind === 'paragraph') parts.push(b.text);
    else if (b.kind === 'bullets') parts.push(b.items.map((i) => `- ${i}`).join(' '));
    else parts.push(`Table: ${b.columns.join(' | ')}; ${b.rows.slice(0, 3).map((r) => r.join(' | ')).join(' / ')}`);
  }
  const text = parts.join(' ').replace(/\s+/g, ' ').trim();
  return text.length > 900 ? `${text.slice(0, 900)} (…)` : text || '(empty)';
}

/** A skill's example run in words, for the model. */
function runText(run: ExampleRun): string {
  return [
    run.steps.length ? `Its steps: ${run.steps.map((s) => `${s.name}${s.detail ? ` (${s.detail})` : ''}${s.result ? `: ${s.result}` : ''}`).join('; ')}` : '',
    run.how.length ? `How it was done:\n${run.how.map((h) => `- ${h.step}: read ${h.read.join(', ') || '(not named)'}; found ${h.found ?? '(not said)'}; did, and why: ${h.did ?? '(not said)'}${h.left ? `; left to the person: ${h.left}` : ''}`).join('\n')}` : '',
    run.check.length ? `What to check before using it: ${run.check.join('; ')}` : '',
    `What it makes: ${run.make.join(', ')}, besides the "What Cowork did" page and the result card in the chat`,
    run.answer ? `The answer in the chat: ${run.answer.text.join(' ')}` : '',
    run.message ? `The ${run.message.channel === 'teams' ? 'Teams message' : 'email'} to ${run.message.to ?? '(a role)'}: ${[run.message.subject, ...run.message.body].filter(Boolean).join(' ')}` : '',
    run.headline ? `The result's headline: ${run.headline}` : '',
    run.findings.length ? `Items for review: ${run.findings.map((x) => `${x.title}${x.status ? ` (${x.status})` : ''}`).join('; ')}` : '',
    run.people.length ? `What people do: ${run.people.join('; ')}` : '',
  ].filter(Boolean).join('\n');
}

/** Everything the walkthrough is written from, as the model reads it. */
export function walkthroughBrief(w: Workshop, f: WalkthroughFacts, t: T): string {
  const kit = w.demoKit!;
  const main = new Set(f.steps.map((s) => s.number));
  const c = w.case ? normaliseCase(w.case) : undefined;
  const fmt: Fmt = { t, locale: f.locale, currency: c?.currency ?? 'GBP' };
  const caseText = c ? [
    c.headline ? `Why the headline outcome matters: ${c.headline}` : '',
    c.challenge ? `The business challenge: ${c.challenge}` : '',
    c.team.role ? `The team: ${c.team.role}${c.team.owner ? `, led by ${c.team.owner}` : ''}` : '',
    ...c.outcomes.map((o) => `- ${o.headline ? '[headline] ' : ''}${o.name}: ${movement(o, fmt)} ${o.measure}${o.why ? `. Why it moves: ${o.why}` : o.link ? `. How: ${o.link}` : ''}`),
    f.value ? `Money a year the case models, after a ${f.value.risk}% allowance for risk: ${f.value.text} (modelled, not promised).` : 'The case claims no money.',
  ].filter(Boolean).join('\n') : '(no case yet)';
  const skills = [...new Map(f.steps.filter((s) => s.skill).map((s) => [s.skill!.name, s])).values()].map((s) => [
    `## ${s.skill!.name}: ${s.skill!.title}`,
    s.skill!.summary ?? '',
    s.skill!.steps.length ? `Its planned steps: ${s.skill!.steps.map((x) => `(${x.uses}) ${x.text}`).join(' ')}` : '',
    s.skill!.outputs.length ? `Its planned outputs: ${s.skill!.outputs.join(' ')}` : '',
    s.run ? `Its example run, on the skill's own made-up sample files:\n${runText(s.run)}` : 'No example run is kept for it: take its steps from the plan and the movie.',
  ].filter(Boolean).join('\n')).join('\n\n');
  return `# The meeting
Organisation: ${f.customer}
The work: ${f.process}
The person whose work it is: ${f.persona}
Who decides: ${f.decider}
The demo: ${kit.title}
${kit.premise}

${briefText(w.brief, isPreWorkshop(w)) || '# Proposed outcome\n(no goal is written yet: use the case\'s headline outcome)'}
${w.verdicts?.length ? `\n# The user's ideas, and what the evidence says\n${w.verdicts.map((v) => `- ${v.idea}: ${v.verdict}. ${v.why}`).join('\n')}\n` : ''}
# Today's work (the diagnosis of today's process)
${diagnosisText(w.diagnosis)}

# The case
${caseText}

# The demo's steps (the walkthrough explains the main ones)
${kit.steps.map((s, i) => `${i + 1}.${main.has(i + 1) ? ' [main]' : ''} ${s.title}
   The prompt, as typed: "${s.prompt}"
   Skill: ${s.skill ?? '(none)'}; files: ${s.documents.join(', ') || '(none)'}
   Shows: ${s.shows}
   Proves: ${s.value}`).join('\n')}

# The demo's files (made up, in the shape of the organisation's own)
${kit.documents.map((d) => `- ${d.file} (${d.kind}): ${d.title}. Why the demo needs it: ${d.purpose}${d.basis ? ` Stands for: ${d.basis.data}.` : ''}
  Content: ${documentText(d)}`).join('\n')}
${kit.flaw ? `\nThe planted issue: ${kit.flaw.what} (in ${kit.flaw.document}; caught at step ${kit.flaw.step}). What Cowork says, and what the presenter points out: ${kit.flaw.catch}\n` : ''}
# The skills the main steps run
${skills || '(no skill is named for the main steps)'}

# The concept movie
What it shows Cowork do: ${f.film.steps.join('; ') || '(not given)'}
What it shows Cowork make: ${f.film.outputs.map((o) => `${o.name} (${o.type})${o.cap ? `: ${o.cap}` : ''}`).join('; ') || '(not given)'}
Its narration, beat by beat:
${kit.narration.map((n) => `- ${n.beat}: ${n.text}`).join('\n') || '(none)'}

# A question for the team and the next step (use these, or better ones from the brief)
Question: ${f.question}
Next step: ${f.next.text}

# The scenes to write, in this order (${slots(f).length} of at most ${MAX_SCENES})
${slots(f).map((s, i) => `${i + 1}. ${slotName(s)}`).join('\n')}`;
}

/** The example run of each skill the demo names, by the skill's name, from the skill's current version: none for a skill without one. */
async function exampleRuns(user: User, w: Workshop): Promise<Map<string, ExampleRun>> {
  const runs = new Map<string, ExampleRun>();
  const names = new Set((w.demoKit?.steps ?? []).map((s) => s.skill).filter((s): s is string => Boolean(s)));
  for (const name of names) {
    const ref = w.skills.find((k) => k.name === name);
    if (!ref) continue;
    const version = await getJson<{ files?: SkillFile[] }>(keys.skillVersion(user, w.id, ref.id, ref.version)).catch(() => null);
    const run = readExampleRun(version?.files?.find((x) => x.path === 'examples/pack-model.json')?.body);
    if (run) runs.set(name, run);
  }
  return runs;
}

/** The scenes as a model writes them (the deck's choice of model), or undefined when no model is there or it saves none. */
async function written(user: User, w: Workshop, f: WalkthroughFacts, fallback: WalkthroughScene[], settings: Settings, t: T, say: Progress) {
  const models = await listModels(await githubToken(user));
  const model = settings.analysisModel && models.some((m) => m.id === settings.analysisModel) ? settings.analysisModel : defaultModel(models);
  if (!model) return undefined;
  let scenes: WalkthroughScene[] | undefined;
  let calls = 0;
  const save = structuredTool('save_walkthrough', 'Save the walkthrough: every scene, in order.', WalkthroughArgs, (v) => {
    calls++;
    const tidy = tidyScenes(v.scenes, f, t);
    // The model is asked twice for scenes it left out; after that they are put together from the workshop.
    if (tidy.missing.length && calls < 3) return `Not saved. Write these scenes too, and call save_walkthrough again with every scene: ${tidy.missing.join(', ')}.`;
    scenes = tidy.scenes;
    return 'Saved.';
  });
  await runAgent({
    user, model, effort: 'medium',
    system: `${SYSTEM}\n\n${languageInstruction(f.locale)}`,
    prompt: walkthroughBrief(w, f, t),
    tools: [save],
    // Demo mode: the scenes put together from the workshop, saved through the same tool a model calls.
    demo: async (run) => { await saved(run, 'save_walkthrough', { scenes: fallback }); },
    onProgress: say,
    until: () => (scenes ? undefined : 'Call save_walkthrough now, with every scene.'),
    maxTurns: 3,
  });
  return scenes ? { scenes, ...(isDemo() ? {} : { model }) } : undefined;
}

/**
 * Writes the walkthrough of the demo in the person's language and keeps it with the workshop: one model run (save_walkthrough) from the
 * goal, today's diagnosis, the case, the demo's design, the skills with their example runs and the film's narration. Without a model, in
 * demo mode, or when the model fails, the same scenes are put together from the same facts, so there is always one to present.
 */
export async function writeWalkthrough(user: User, workshopId: string, say: Progress): Promise<Walkthrough> {
  const w = await getWorkshop(user, workshopId);
  if (!w.demoKit) throw new Error('Design the demo first.');
  const settings = await readSettings(user);
  const locale: Locale = settings.language ?? DEFAULT_LOCALE;
  const t = tFor(locale);
  const facts = factsFor(w, await exampleRuns(user, w), locale, t)!;
  const fallback = fallbackScenes(facts, t);
  say('Writing the walkthrough');
  const made = await written(user, w, facts, fallback, settings, t, say).catch((error) => {
    console.warn(`[walkthrough] ${workshopId}: put together without a model: ${(error as Error).message}`);
    return undefined;
  });
  const walkthrough: Walkthrough = {
    scenes: made?.scenes ?? fallback, locale, basis: walkthroughBasis(w, locale), createdAt: now(), ...(made?.model ? { model: made.model } : {}),
  };
  await updateWorkshop(user, workshopId, (x) => { x.walkthrough = walkthrough; });
  return walkthrough;
}

/** Writes the walkthrough in a run of its own, which the Demo tab follows; the one already going for this workshop, if there is one. */
export function startWalkthrough(user: User, workshopId: string) {
  return startJob(user, 'walkthrough', workshopId, async (say) => {
    const made = await writeWalkthrough(user, workshopId, say);
    return { scenes: made.scenes.length, model: made.model ?? null };
  });
}
