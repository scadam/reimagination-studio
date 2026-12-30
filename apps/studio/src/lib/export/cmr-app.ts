import JSZip from 'jszip';
import { normaliseCase } from '../case';
import { movement, type Fmt } from '../case/explain';
import { NotFound } from '../data';
import { tFor } from '../i18n/catalogs';
import { DEFAULT_LOCALE, localeInfo, type Locale } from '../i18n/locales';
import type { T } from '../i18n/translate';
import { renderDocument } from '../kit/documents';
import { serverByNeed } from '../links';
import type { ServerRef, SkillSuggestion, ToolNeed, Workshop } from '../model';
import { fileSlug } from './plugin';

/*
 * The app package of a plan that is an app (routing cmr): a web app many people use, built with Cowork's app builder or Copilot Code and
 * published to Copilot Managed Runtime. It is written from what the workshop already holds, with no model run, so the same workshop gives
 * the same package: README.md, app-brief.md (in the person's language), prompt.md (a ready prompt for the app builder) and the demo's
 * documents as sample data.
 */

/** One file of an app package: its path in the zip, and its text or bytes. */
export type AppPackageFile = { path: string; body: string | Buffer };

/** A system the app reads or changes, as the brief lists it: its name, state, whether it changes data, its tools and why it is needed. */
type Source = { system: string; state: 'demo' | 'live' | 'build'; writes: boolean; tools: { name: string; description: string }[]; why?: string };

const one = (s: string) => s.replace(/\s+/g, ' ').trim();
const list = (items: string[]) => items.map(one).filter(Boolean).join('; ');

/** The people who use the app: the to-be process's user and role lanes, each with what they do there; else the plan's owner. */
function usersOf(w: Workshop, s: SkillSuggestion): { role: string; does: string[] }[] {
  const d = w.toBe;
  const lanes = (d?.lanes ?? []).filter((l) => l.kind === 'user' || l.kind === 'role');
  const users = lanes.map((l) => ({ role: one(l.label), does: (d?.nodes ?? []).filter((n) => n.lane === l.id).map((n) => one(n.label)).filter(Boolean).slice(0, 4) }));
  if (users.length) return users;
  const owner = s.conversion?.owner?.trim();
  return owner ? [{ role: owner, does: [] }] : [];
}

/** The systems the app reads or changes: each planned system with the server built for it (demo or live), then any other server. */
function sourcesOf(w: Workshop): Source[] {
  const built = serverByNeed(w.toolNeeds, w.servers);
  const state = (server?: ServerRef): Source['state'] => (!server ? 'build' : server.kind === 'demo' ? 'demo' : 'live');
  const toolsOf = (need?: ToolNeed, server?: ServerRef) => (server?.tools?.length
    ? server.tools.map((t) => ({ name: t.name, description: one(t.description), readOnly: t.readOnly !== false }))
    : (need?.tools ?? []).map((t) => ({ name: t.name, description: one(t.description), readOnly: t.readOnly })));
  const linked = new Set([...built.values()].map((v) => v.id));
  return [
    ...w.toolNeeds.map((n) => ({ need: n, server: built.get(n.id) })),
    ...w.servers.filter((v) => !linked.has(v.id)).map((v) => ({ need: undefined, server: v })),
  ].map(({ need, server }) => {
    const tools = toolsOf(need, server);
    return {
      system: one(need?.system ?? server?.system ?? server?.name ?? ''), state: state(server), writes: tools.some((t) => !t.readOnly),
      tools: tools.map(({ name, description }) => ({ name, description })), ...(need?.why ? { why: one(need.why) } : {}),
    };
  }).filter((x) => x.system);
}

/** The data the app keeps: the grounding's documents and data sets with their real fields; else the demo's sheets and their columns. */
function dataOf(w: Workshop): { name: string; where?: string; fields: string[] }[] {
  const primer = (w.grounding?.primer.data ?? []).filter((d) => d.fields.length).map((d) => ({ name: one(d.name), ...(d.system ? { where: one(d.system) } : {}), fields: d.fields.map(one) }));
  if (primer.length) return primer;
  return (w.demoKit?.documents ?? []).flatMap((doc) => (doc.sheets ?? []).map((sheet) => ({ name: one(sheet.name || doc.title), where: doc.file, fields: sheet.columns.map(one) })))
    .filter((x) => x.fields.length);
}

/** Whether the plan works with Microsoft 365 itself (mail, files, meetings, people): built-in tools or Work IQ steps. */
const usesM365 = (s: SkillSuggestion) => s.builtins.length > 0 || s.steps.some((x) => x.uses === 'workiq');

/** The KPIs the app moves, from the case (today's figure to the target), and the plan's own measure. */
function measuresOf(w: Workshop, s: SkillSuggestion, t: T, locale: Locale): string[] {
  const out: string[] = [];
  if (w.case) {
    const c = normaliseCase(w.case, t);
    const f: Fmt = { t, locale, currency: c.currency };
    const mine = c.outcomes.filter((o) => o.skill === s.name);
    for (const o of (mine.length ? mine : c.outcomes).slice(0, 6)) out.push(`**${one(o.name)}**: ${movement(o, f)} ${one(o.measure)}`);
  }
  if (s.conversion?.measure) out.push(`${one(s.conversion.measure)} (${[s.conversion.owner, s.conversion.period].map((x) => one(x ?? '')).filter(Boolean).join(', ')})`);
  return out;
}

/** The screens a first version needs: the list of the work, adding it, the work, the decisions people make, and the results. */
function screensOf(w: Workshop, s: SkillSuggestion, t: T): string[] {
  const item = w.case ? normaliseCase(w.case, t).work.item : t('case.defaultItem');
  const work = s.steps.filter((x) => x.uses !== 'human' && x.uses !== 'judgement').map((x) => x.text);
  const decisions = s.steps.filter((x) => x.uses === 'human' || x.uses === 'judgement').map((x) => x.text);
  return [
    t('cmrApp.screenList', { item }),
    s.inputs.length ? t('cmrApp.screenAdd', { inputs: list(s.inputs) }) : '',
    work.length ? t('cmrApp.screenWork', { steps: list(work) }) : '',
    decisions.length ? t('cmrApp.screenDecide', { decisions: list(decisions) }) : '',
    s.outputs.length ? t('cmrApp.screenResults', { outputs: list(s.outputs) }) : '',
  ].filter(Boolean);
}

/** A system as a line of the brief or the prompt: its name, state and what it needs, then its tools. */
function sourceLines(x: Source, t: T): string[] {
  const state = t(x.state === 'demo' ? 'tools.labelDemo' : x.state === 'live' ? 'tools.labelLive' : 'tools.stateBuild');
  return [`- **${x.system}**: ${state} · ${t(x.writes ? 'tools.permWrite' : 'tools.permRead')}${x.why ? `. ${x.why}` : ''}`, ...x.tools.map((tool) => `  - \`${tool.name}\`: ${tool.description}`)];
}

/**
 * The files of a plan's app package: README.md (what it is, how to build and publish it), app-brief.md (users and roles, screens, data
 * model, data sources and connections, permissions and governance, measures), prompt.md (a ready prompt for Cowork's app builder) and
 * the demo's documents under sample-data/ when the demo is designed. Labels follow the person's language; the workshop's words keep theirs.
 */
export async function cmrAppFiles(w: Workshop, planId: string, locale: Locale = DEFAULT_LOCALE): Promise<AppPackageFile[]> {
  const s = w.suggestions.find((x) => x.id === planId);
  if (!s) throw new NotFound('Skill not found.');
  const t = tFor(locale);
  const customer = w.context.customer;
  const users = usersOf(w, s);
  const screens = screensOf(w, s, t);
  const data = dataOf(w);
  const sources = sourcesOf(w);
  const m365 = usesM365(s);
  const measures = measuresOf(w, s, t, locale);
  const documents = w.demoKit?.documents ?? [];
  const governance = [t('cmrApp.govSignIn'), t('cmrApp.govRoles'), t('cmrApp.govConnectors'), t('cmrApp.govChanges')];

  const readme = [
    `# ${t('cmrApp.title', { title: s.title })}`, '',
    t('cmrApp.what', { customer }), '', one(s.job), '',
    `## ${t('cmrApp.build')}`, '', `- ${t('cmrApp.buildCowork')}`, `- ${t('cmrApp.buildCode')}`, '',
    `## ${t('cmrApp.publish')}`, '', `- ${t('cmrApp.publishCmr')}`, `- ${t('cmrApp.publishGit')}`, '',
    `## ${t('cmrApp.contents')}`, '', `- ${t('cmrApp.fileBrief')}`, `- ${t('cmrApp.filePrompt')}`, ...(documents.length ? [`- ${t('cmrApp.fileSamples')}`] : []), '',
  ].join('\n');

  const brief = [
    `# ${s.title}`, '', one(s.job), ...(s.why ? ['', one(s.why)] : []), '',
    `## ${t('cmrApp.users')}`, '', ...(users.length ? users.map((u) => `- **${u.role}**${u.does.length ? `: ${list(u.does)}` : ''}`) : ['-']), '',
    `## ${t('cmrApp.screens')}`, '', ...screens.map((x, i) => `${i + 1}. ${x}`), '',
    `## ${t('cmrApp.data')}`, '', ...(data.length ? data.map((d) => `- **${d.name}**${d.where ? ` (${d.where})` : ''}: ${d.fields.join(', ')}`) : [t('cmrApp.dataNone')]), '',
    `## ${t('cmrApp.sources')}`, '',
    ...(m365 ? [`- ${t('cmrApp.m365')}`] : []), ...sources.flatMap((x) => sourceLines(x, t)), ...(!m365 && !sources.length ? [t('cmrApp.sourcesNone')] : []), '',
    `## ${t('cmrApp.governance')}`, '', ...governance.map((g) => `- ${g}`), '',
    ...(measures.length ? [`## ${t('cmrApp.measures')}`, '', ...measures.map((m) => `- ${m}`), ''] : []),
  ].join('\n');

  const language = localeInfo(w.locale ?? locale).english;
  const prompt = [
    `# Build this app: ${s.title}`, '',
    `Build a web app for ${customer} with Cowork's app builder or Copilot Code. It is a TypeScript single-page app that runs on Copilot Managed Runtime: people sign in with Microsoft Entra ID, and it uses only the connectors the tenant's policies allow. app-brief.md in this folder has the detail.`, '',
    '## What it is for', '', one(s.job), ...(s.why ? ['', one(s.why)] : []), ...(s.triggers.length ? ['', `People come to it when they say: ${s.triggers.map((x) => `"${one(x)}"`).join(', ')}.`] : []), '',
    '## Who uses it', '', ...(users.length ? users.map((u) => `- ${u.role}${u.does.length ? `: ${list(u.does)}` : ''}`) : ['- The team that does this work.']), '',
    '## Screens', '', ...screens.map((x, i) => `${i + 1}. ${x}`), '',
    '## Data', '', ...(data.length ? data.map((d) => `- ${d.name}: ${d.fields.join(', ')}`) : ['- Choose the fields from the sample data.']),
    documents.length ? `Start from the made-up files in sample-data/ (${documents.map((d) => d.file).join(', ')}) and keep their columns. Never mix them with real data.` : 'Make a few made-up records to try it with, and label them as made up.', '',
    '## Connections', '',
    ...(m365 ? ['- Microsoft 365 (mail, files, meetings and people), through Work IQ.'] : []),
    ...sources.flatMap((x) => [`- ${x.system}: ${x.state === 'build' ? 'not connected yet; use sample data until it is' : x.state === 'demo' ? 'a demo with sample data for now' : 'the live system'}; ${x.writes ? 'reads and changes data' : 'reads data'}.`,
      ...x.tools.map((tool) => `  - ${tool.name}: ${tool.description}`)]),
    ...(!m365 && !sources.length ? ['- None: people type the data in, or upload files.'] : []), '',
    '## Rules', '',
    `- Write every word people see in ${language}: plain words, short sentences, the most important thing first.`,
    '- Each role sees only the screens and data it needs.',
    '- A person confirms every change the app makes in another system. The app never sends, shares or deletes anything on its own.',
    ...(measures.length ? [`- Show these measures on a summary screen: ${measures.map((m) => m.replace(/\*\*/g, '')).join('; ')}.`] : []),
    '- Keep the source in Git. Publish to Copilot Managed Runtime only when the owner agrees.', '',
  ].join('\n');

  const files: AppPackageFile[] = [{ path: 'README.md', body: readme }, { path: 'app-brief.md', body: brief }, { path: 'prompt.md', body: prompt }];
  // A fixed date, so the same design gives the same files.
  const date = new Date('2026-01-05T09:30:00Z');
  for (const d of documents) {
    const r = await renderDocument(d, w.demoKit!.locale, customer, date);
    files.push({ path: `sample-data/${r.file}`, body: r.bytes });
  }
  return files;
}

/** A plan's app package (see cmrAppFiles) as a zip to download, with its file name. */
export async function cmrAppPackage(w: Workshop, planId: string, locale: Locale = DEFAULT_LOCALE): Promise<{ zip: Buffer; fileName: string }> {
  const files = await cmrAppFiles(w, planId, locale);
  const zip = new JSZip();
  const date = new Date('2026-01-05T09:30:00Z');
  for (const f of files) zip.file(f.path, f.body, { date, createFolders: false });
  const title = w.suggestions.find((x) => x.id === planId)!.title;
  return { zip: await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }), fileName: `${fileSlug(title) || 'app'}-app-package.zip` };
}
