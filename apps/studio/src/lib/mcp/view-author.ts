/**
 * Designed views: a model writes each of a demo server's views as an app for the chat, on the view SDK and the design system, for this
 * organisation's storyline (the persona, the demo step that opens the view and what the audience should see, the planted issue, the KPI)
 * and the tool's real result on the demo data. Every save is checked statically (view-check.ts), run in headless Chromium
 * (view-proof.ts) and, once it works, looked at by a second model from its screenshots; what fails goes back to the model, a bounded
 * number of times. A view that still fails keeps the app it had (if that still passes) or falls back to its declarative blocks, and
 * says why.
 */
import { z } from 'zod';
import { listModels } from '../copilot/client';
import { chooseReviewer, familyOf } from '../copilot/reviewer';
import { runAgent, structuredTool, type Progress } from '../copilot/run';
import { isDemo } from '../env';
import { githubToken } from '../github';
import { isRtl, languageInstruction, localeInfo, DEFAULT_LOCALE } from '../i18n/locales';
import type { User } from '../identity/session';
import type { DemoKit, Outcome, SkillSuggestion, Workshop } from '../model';
import { normalizeView, renderApp, type AppView, type Block, type ViewApp } from './apps';
import { execute } from './executor';
import { appProblems, APP_BYTES, toolsCalled } from './view-check';
import { DESIGN_GUIDE } from './view-design';
import { proofAvailable, proveView, withProofBrowser, BUDGET, type Proof, type Shot } from './view-proof';
import { SDK_GUIDE } from './view-sdk';
import type { Browser } from 'playwright-core';
import type { DemoServer, DemoTool } from './types';

/** How many times the model may save a view (each save is checked); the visual review's must-fix findings get one of them. */
export const APP_ATTEMPTS = 5;
/** Views designed at once. */
const CONCURRENCY = 3;
/** The longest one view may take, in minutes, before it falls back. */
const VIEW_MINUTES = 15;

/* ---------- what the model is told ---------- */

/** What the view must do, from its plan's blocks: the commit of a review, the choice of a collect view, the plan's actions. */
function contract(view: AppView): string[] {
  const v = normalizeView(view);
  const lines: string[] = [];
  const map = (args: Record<string, string> | undefined) => Object.entries(args ?? {}).map(([k, t]) => `${k}: ${t}`).join(', ');
  for (const b of v.blocks as Block[]) {
    if (b.kind === 'review' && b.commit) {
      lines.push(`Review: the proposed items are in "${b.path ?? 'items'}" (key ${b.key}, title ${b.titleField}). All start approved; the person can untick any${b.edit?.length ? ` and edit ${b.edit.map((e) => `${e.field} (${e.label})`).join(', ')}` : ''}. One main button (data-main, labelled like "${b.commit.label}") asks once with app.confirm (${b.commit.confirm ? `"${b.commit.confirm}"` : 'what will be written, where'}), then calls ${b.commit.tool}({${map(b.commit.args)}}) for each approved item — {field} means the item's field — shows each outcome on its row, then app.say() a summary for the conversation like "${b.message ?? '{done} written, {failed} failed, {skipped} left out: {list}'}" listing what was written (with the references the write returned), what failed and what was left out. Nothing is written before the person confirms.`);
    }
    if (b.kind === 'picker') {
      lines.push(`Choice: the person picks records from "${b.path ?? 'items'}" (key ${b.key}, title ${b.titleField})${b.assign ? `, and for each one an option from "${b.assign.path}" where ${b.assign.match} equals the record's ${b.assign.on} (${b.assign.label})` : ''}. One main button (data-main, "${b.submit?.label ?? 'Continue'}") sends the choice to the conversation with app.say(), like "${b.submit?.message ?? 'Use these {count}: {list}'}" with each chosen key and what it is${b.submit?.tool ? `, after calling ${b.submit.tool}({${map(b.submit.args)}})` : ''}.`);
    }
    for (const a of b.actions ?? []) lines.push(`Action "${a.label}": ${a.tool}({${map(a.args)}})${a.confirm ? ` after confirming "${a.confirm}"` : ''}${a.message ? `, then app.say("${a.message}")` : ''}.`);
    if (b.kind === 'form' && b.tool) lines.push(`Form: a few fields (${(b.inputs ?? []).join(', ') || 'the tool\'s arguments'}) and a button (data-main) that calls ${b.tool}${b.message ? ` and then app.say("${b.message}")` : ''}.`);
  }
  if (!lines.length) lines.push(`The plan drew it as: ${v.blocks.map((b) => `${b.kind}${b.title ? ` "${b.title}"` : ''}`).join(', ')}. Treat that as a hint of what matters, not a layout.`);
  return lines;
}

/** The result as the model reads it: lists cut until the JSON is small enough, with how long each list really is. */
export function sample(result: unknown, budget = 14_000): string {
  const counts: string[] = [];
  const count = (v: unknown, path: string, depth: number) => {
    if (Array.isArray(v)) { counts.push(`${path || '(result)'}: ${v.length}`); if (v[0] && typeof v[0] === 'object') count(v[0], `${path}[]`, depth + 1); return; }
    if (v && typeof v === 'object' && depth < 3) for (const [k, x] of Object.entries(v)) count(x, path ? `${path}.${k}` : k, depth + 1);
  };
  count(result, '', 0);
  const cut = (v: unknown, items: number, chars: number): unknown => {
    if (Array.isArray(v)) return v.length > items ? [...v.slice(0, items).map((x) => cut(x, items, chars)), `… ${v.length - items} more`] : v.map((x) => cut(x, items, chars));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cut(x, items, chars)]));
    return typeof v === 'string' && v.length > chars ? `${v.slice(0, chars)}…` : v;
  };
  let text = JSON.stringify(result, null, 1);
  for (const [items, chars] of [[12, 400], [8, 240], [5, 160], [3, 120], [2, 80]] as const) {
    if (text.length <= budget) break;
    text = JSON.stringify(cut(result, items, chars), null, 1);
  }
  return `${text.slice(0, budget)}\nList sizes in the full result: ${counts.join('; ') || 'none'}`;
}

const figure = (o: Outcome, which: 'baseline' | 'target') => (o[which]?.value == null ? '?' : `${o[which]!.value}${o.unit === '%' ? '%' : o.unit === 'money' ? '' : ` ${o.unit}`}`);

/** The record references a text names (INV-DL-30917, SIM-AW-20103, CQ-20103). */
const references = (text: string) => [...new Set(text.match(/\b[A-Z][A-Z0-9]{1,}(?:-[A-Z0-9]+)+\b/g) ?? [])];

/**
 * Whether the demo's planted issue is in this view's data: a view shows only its data, so the issue is pointed out where its records are
 * and left alone where they are not (another server's records, or a document's).
 */
export function plantedNote(kit: DemoKit | undefined, result: unknown): string {
  if (!kit?.flaw) return '';
  const refs = references(`${kit.flaw.what} ${kit.flaw.catch}`);
  const data = JSON.stringify(result ?? null);
  const here = refs.filter((r) => data.includes(r));
  if (here.length) return `The planted issue is about ${here.join(', ')}, which ${here.length === 1 ? 'is' : 'are'} in this view's data: make that record the exception that stands out (highlighted, named, with what to check). The data holds the system's figures, which may be the very ones the demo shows to be wrong: show them as the system's, and give a corrected figure only as what the story's documents say (e.g. "the quote says £48"), never as if the system held it.`;
  return `The planted issue is not in this view's data${refs.length ? ` (${refs.join(', ')} are not in it)` : ''}: do not mention it, its people or its amounts here. Make the exceptions this data does have stand out instead.`;
}

/** The storyline the view serves, from the workshop: the demo's premise and persona, the step it shows in, the planted issue, the KPI. */
export function storyFor(workshop: Pick<Workshop, 'context' | 'demoKit' | 'case' | 'suggestions'>, view: AppView, tool: string): string {
  const kit: DemoKit | undefined = workshop.demoKit;
  const lines = [`Organisation: ${workshop.context.customer} — ${workshop.context.process}`];
  if (kit) {
    lines.push(`Demo: ${kit.title}. ${kit.premise}`, `The person at the keyboard: ${kit.persona}`);
    const title = view.title.toLowerCase();
    const at = kit.steps.findIndex((s) => (s.tool ?? '').split(/[,\s]+/).includes(tool) || (s.view ?? '').toLowerCase().includes(title));
    if (at >= 0) {
      const s = kit.steps[at]!;
      lines.push(`The demo step that opens this view (step ${at + 1}, "${s.title}"): the presenter types "${s.prompt}". The audience should see: ${s.shows} The moment that proves the value: ${s.value}`);
    }
    if (kit.flaw) lines.push(`The planted issue the demo catches: ${kit.flaw.what} What the presenter points out: ${kit.flaw.catch}`);
  }
  const outcomes = workshop.case && 'outcomes' in workshop.case ? workshop.case.outcomes : [];
  const outcome = outcomes.find((o) => o.headline) ?? outcomes[0];
  if (outcome) lines.push(`The KPI the team cares about: ${outcome.name} — ${outcome.measure}, from ${figure(outcome, 'baseline')} to ${figure(outcome, 'target')}. ${outcome.link}`);
  const skill: SkillSuggestion | undefined = workshop.suggestions.find((s) => s.name === view.skill);
  if (skill) {
    const step = skill.steps.findIndex((s) => s.tool === tool);
    lines.push(`The skill that opens it: ${skill.title} (${skill.name}) — ${skill.job}${step >= 0 ? ` It calls ${tool} at step ${step + 1}: ${skill.steps[step]!.text}` : ''}`);
  }
  return lines.join('\n');
}

const PURPOSE: Record<string, string> = {
  collect: 'collect — the person chooses what to work on; the choice goes back to the conversation',
  review: 'review — the person approves changes before anything is written to the system',
  present: 'present — the state of the work or the outcome of the run, and what to do next',
  record: 'record — one record in depth, and what to do about it',
};

/**
 * Two views written the way the model should write them (another organisation, for the pattern, never the content). They are kept
 * with ‹ for a backtick and #{ for an interpolation, so that they can sit in a template here.
 */
export const EXAMPLES = String.raw`// Example 1 (present): Fabrikam field service — "Today's engineer visits"
const { html, ui, fmt } = app;
app.render((data, ctx) => {
  const jobs = data.jobs || [];
  if (!jobs.length) return html‹<div class="answer">No visits today</div>#{ui.empty('Nothing is booked for today.')}‹;
  const late = jobs.filter((j) => j.status === 'Late');
  const done = jobs.filter((j) => j.status === 'Done');
  const worst = late.slice().sort((a, b) => b.minutes_late - a.minutes_late)[0];
  return html‹
    <div>
      <div class="answer">#{done.length} of #{jobs.length} visits done · <span class="#{worst ? 'bad' : 'good'}">#{late.length} running late</span></div>
      #{worst ? html‹<div class="lede">SLA at risk for #{fmt.money(app.sum(late, 'contract_value'))} of contracts</div>‹ : ''}
    </div>
    <div class="kpis">
      #{ui.kpi({ label: 'Late', value: late.length, sub: 'past their window', tone: late.length ? 'bad' : 'good', icon: 'clock' })}
      #{ui.kpi({ label: 'Done', value: done.length, sub: fmt.ratio(done.length / jobs.length), tone: 'good', icon: 'check' })}
      #{ui.kpi({ label: 'First-time fix', value: fmt.pct(data.first_time_fix), icon: 'bolt' })}
    </div>
    #{worst ? ui.alert({ tone: 'bad', title: html‹#{worst.job_id} · #{worst.site} · #{worst.minutes_late} min late‹, body: worst.reason,
      action: html‹<button class="btn sm primary" data-act="reassign" data-key="#{worst.job_id}">Request reassignment</button>‹ }) : ''}
    #{ui.table(jobs, [
      { label: 'Visit', value: 'job_id', w: '18%' },
      { label: 'Site', value: 'site' },
      { label: 'Window', value: (j) => fmt.time(j.window_start), w: '16%' },
      { label: 'Status', value: 'status', w: '20%', format: (s) => ui.pill(s) },
    ], { limit: 4, key: 'job_id', highlight: (j) => (j === worst ? 'bad' : '') })}
    <div class="only-full split">
      <div class="stack"><div class="sec">By engineer</div>#{ui.bars(app.group(jobs, 'engineer'), { label: 'key', value: 'count' })}</div>
      <div class="stack"><div class="sec">Today</div>#{ui.timeline(jobs.map((j) => ({ when: fmt.time(j.window_start), title: j.site, sub: j.status, tone: j.status })))}</div>
    </div>‹;
});
app.on('click', '[data-act=reassign]', (el) => app.say(‹Reassign visit #{el.dataset.key} to the nearest free engineer and tell the customer.‹));

// Example 2 (review): Northwind accounts payable — "Approve this week's payment run"
const off = new Set();      // payments the person has unticked
const outcome = {};         // payment_id -> { ok, text }
const selected = (p) => !p.flag && !off.has(p.payment_id) && !outcome[p.payment_id]?.ok;
app.render((data, ctx) => {
  const items = data.items || [];
  const on = items.filter(selected);
  const held = items.filter((p) => p.flag || off.has(p.payment_id));
  const flagged = items.filter((p) => p.flag);
  const released = items.filter((p) => outcome[p.payment_id]?.ok);
  app.strip({ pill: on.length ? 'Needs approval' : '', tone: 'warn' });
  if (!items.length) return ui.empty('No payments to review.');
  return html‹
    <div class="answer">#{fmt.money(app.sum(on, 'amount'))} selected · #{released.length} released · #{held.length} held</div>
    #{flagged.slice(0, ctx.full ? flagged.length : 1).map((p) => ui.alert({ tone: 'bad', title: html‹On hold: #{p.supplier} · #{fmt.money(p.amount)}‹, body: p.flag }))}
    <div class="list">#{items.slice(0, ctx.full ? items.length : 4).map((p) => html‹
      <label class="li #{p.flag ? 'bad' : ''}">
        <input type="checkbox" data-pick="#{p.payment_id}" #{selected(p) ? 'checked' : ''} #{p.flag || outcome[p.payment_id]?.ok ? 'disabled' : ''}>
        <span class="grow"><span class="li-t">#{p.supplier}</span> <span class="li-s">#{p.invoice} · due #{fmt.day(p.due)}</span></span>
        #{p.flag ? ui.pill('On hold', 'bad') : ''}
        #{outcome[p.payment_id] ? ui.pill(outcome[p.payment_id].text, outcome[p.payment_id].ok ? 'good' : 'bad') : html‹<b class="num">#{fmt.money(p.amount)}</b>‹}
      </label>‹)}#{ui.more(ctx.full ? 0 : items.length - 4)}</div>
    <div class="actions"><span class="hint">Only selected payments will be released</span>
      <button class="btn primary" data-main #{on.length ? '' : 'disabled'}>Release #{fmt.count(on.length, 'payment', 'payments')}</button></div>‹;
});
app.on('change', '[data-pick]', (el) => { if (el.checked) off.delete(el.dataset.pick); else off.add(el.dataset.pick); app.update(); });
app.on('click', '[data-main]', async () => {
  const items = (app.data.items || []).filter(selected);
  if (!items.length || !(await app.confirm(‹Release #{items.length} payments (#{fmt.money(app.sum(items, 'amount'))}) in the payment run?‹, { ok: 'Release payments' }))) return;
  const lines = [];
  for (const p of items) {
    try { const r = await app.call('release_payment', { payment_id: p.payment_id }); outcome[p.payment_id] = { ok: true, text: r.reference || 'Released' }; lines.push(‹- #{p.supplier}: released (#{r.reference})‹); }
    catch (e) { outcome[p.payment_id] = { ok: false, text: 'Failed' }; lines.push(‹- #{p.supplier}: failed (#{e.message})‹); }
    app.update();
  }
  const left = (app.data.items || []).filter((p) => p.flag || off.has(p.payment_id)).map((p) => p.supplier);
  app.say(‹Released #{items.filter((p) => outcome[p.payment_id]?.ok).length} payments:\n#{lines.join('\n')}#{left.length ? ‹\nHeld back: #{fmt.list(left)}‹ : ''}‹);
});`.replace(/‹/g, '`').replace(/#\{/g, '${');

/** What the model that writes a view is told: the job, the rules of the chat, the SDK and the design system. */
export const AUTHOR_SYSTEM = `You are a senior product designer and front-end engineer at Microsoft. You build MCP Apps: small interactive views that
Microsoft 365 Copilot Cowork shows inside the chat when a tool runs, for live demonstrations. You write one view at a
time as JavaScript (and, rarely, a little CSS) on the view SDK and the design system below, for this organisation's storyline. You
respond only by calling save_view_app.

# What makes a view excellent
- It answers the person's question at this moment at a glance: the headline (one line, with the figure that matters), the
  3 to 5 figures that support it, the exception that needs a person (named, with its figures) and the next step.
- Inline it fits the chat: at 640 px wide it is at most ${BUDGET.height} px tall (the SDK's strip takes 36), with no scroll bar and
  nothing scrolling inside it. Summarise: top rows with "+N more" (ui.table limit, ui.more), counts rather than lists.
  Full screen (ctx.full, about 960 × 720, it may scroll) shows everything: the complete lists, details, charts, a timeline,
  in a richer layout (.split columns).
- It is specific to this organisation and this step: their words, their records, their units; the planted issue stands out
  (a red callout, the row highlighted, the figure in red) whenever the data shows it. Nothing generic, no walls of text, no
  field names as labels ("Promise", not "promise_at"), no ids without what they are.
- Colour carries meaning only: red needs a person, amber is waiting, green is done, the brand colour is for emphasis.
- Every figure is computed from the data the view receives (app.data), never typed in from the example: the same view is opened
  with other arguments and after writes. Use only the fields you can see in the data; never guess other field names. Rules
  from the storyline (a ceiling, an approval limit) may label a threshold, but every record, figure, date and status comes
  from the data.
- It is robust: empty lists, missing fields and failed calls show a clear state, never "undefined" or an error.
- It behaves: nothing goes to the conversation, and nothing is written, without the person's click (the SDK enforces it);
  writes are confirmed once in the SDK's sheet with a sentence that says what changes where; the main action is marked
  data-main.

${SDK_GUIDE}

${DESIGN_GUIDE}

# Examples (another organisation: for the patterns, never the content)
\`\`\`js
${EXAMPLES}
\`\`\``;

/** The brief for one view. */
function authorPrompt(o: { server: DemoServer; view: AppView; tool: DemoTool; args: Record<string, unknown>; result: unknown; story: string; planted: string; instruction?: string; previous?: ViewApp }): string {
  const v = normalizeView(o.view);
  const locale = o.server.locale ?? DEFAULT_LOCALE;
  const tools = o.server.tools.map((t) => {
    const props = Object.entries(t.inputSchema.properties ?? {}).map(([k, p]) => `${k}${t.inputSchema.required?.includes(k) ? '*' : ''}: ${p.type ?? 'any'}${p.description ? ` (${p.description.slice(0, 120)})` : ''}`).join('; ');
    return `- ${t.name} (${t.readOnly ? 'read' : 'WRITE'}): ${t.description.slice(0, 260)} Arguments: ${props || 'none'}.`;
  }).join('\n');
  const brand = o.server.brand;
  return `# The storyline
${o.story}${o.planted ? `\n${o.planted}` : ''}${o.instruction ? `\n\nThe person asked for this change to the server and its views: "${o.instruction}". Apply it to this view where it applies.` : ''}

# This view
"${v.title}"${v.subtitle ? ` — ${v.subtitle}` : ''}. Purpose: ${PURPOSE[v.purpose] ?? v.purpose}.${v.moment ? ` Moment: ${v.moment}.` : ''}${v.skill ? ` Skill: ${v.skill}.` : ''}
Cowork opens it when it calls ${o.tool.name}(${JSON.stringify(o.args).slice(0, 600)}): ${o.tool.description}
${v.brief ? `What the person must see at a glance (from the plan): ${v.brief}\n` : ''}What it must do:
${contract(o.view).map((l) => `- ${l}`).join('\n')}

# The data it opens with: the real result of that call on the demo data
\`\`\`json
${sample(o.result)}
\`\`\`

# The server's tools (app.call; * marks a required argument)
${tools}

# Brand and language
${brand?.name ?? o.server.name}${brand?.tagline ? ` — ${brand.tagline}` : ''}. The colours are applied for you; currency ${brand?.currency ?? 'GBP'}. The SDK's strip already shows the logo and the title "${v.title}"; set its subtitle or pill with app.strip() if that helps (e.g. the run's date, "2 to hold").
${languageInstruction(locale)}
Every word the view shows is in ${localeInfo(locale).english}.${isRtl(locale) ? ' The page runs right to left (dir="rtl"): in your own CSS use margin-inline-start/-end, padding-inline-start/-end, inset-inline-start/-end and text-align: start/end, never left or right.' : ''}
${o.previous ? `\n# The view as it is now (change it as asked; keep what works)\n\`\`\`js\n${o.previous.js.slice(0, APP_BYTES)}\n\`\`\`${o.previous.css ? `\n\`\`\`css\n${o.previous.css}\n\`\`\`` : ''}\n` : ''}
# Now
Design the view, then call save_view_app with js, css only if needed, and expects: 2 to 5 short strings the inline view shows at a
glance exactly as rendered (the headline figure, the exception's record). It checks the code, runs it in a browser at 400, 640 and
720 px wide, light and dark, inline and full screen, clicks every control, then a designer looks at the screenshots. Fix what it
reports and call it again.`;
}

/* ---------- the visual review ---------- */

/** A second model's look at the screenshots: what a person takes away at a glance, its verdict, and what must and should change. */
export type ViewReview = { model: string; glance: string; verdict: 'excellent' | 'good' | 'weak'; must: string[]; should: string[] };

const ReviewArgs = z.object({
  glance: z.string().describe('What a person takes away in three seconds, in one sentence.'),
  verdict: z.enum(['excellent', 'good', 'weak']).catch('good'),
  must: z.array(z.string()).max(5).default([]).describe('Only what would embarrass the presenter or mislead the people watching.'),
  should: z.array(z.string()).max(5).default([]).describe('Polish worth doing.'),
});

/** Has the reviewer judge a view's screenshots against the storyline and its data; undefined when no review could be made. */
export async function reviewShots(user: User, model: string, o: { story: string; planted: string; data: string; view: AppView; shots: Shot[]; signal?: AbortSignal }): Promise<ViewReview | undefined> {
  const pick = ['inline-light', 'inline-dark', 'full-light'].map((n) => o.shots.find((s) => s.name === n)).filter((s): s is Shot => Boolean(s));
  if (!pick.length) return undefined;
  let saved: ViewReview | undefined;
  const v = normalizeView(o.view);
  const tool = structuredTool('save_review', 'Save your review of the view.', ReviewArgs, (r) => {
    saved = { model, glance: r.glance, verdict: r.verdict, must: r.must, should: r.should };
    return 'Saved.';
  });
  await runAgent({
    user, model, effort: 'medium', signal: o.signal, idleMs: 5 * 60_000,
    system: 'You are a demanding design lead who reviews MCP App views for live Microsoft 365 Copilot Cowork demonstrations. You judge screenshots as the people watching would see them. Respond only by calling save_review.',
    prompt: `Somebody will show this view in a live demo. It appears inside the Cowork chat (inline, ${BUDGET.width} px wide: the first image is light, the second dark) and opens full screen (the third image).

${o.story}
${o.planted}

The view: "${v.title}" (${PURPOSE[v.purpose] ?? v.purpose}${v.moment ? `; ${v.moment}` : ''}).${v.brief ? ` What the person must see at a glance: ${v.brief}` : ''}
It shows only the data its tool returned, which it cannot change (lists cut here):
${o.data}

Judge it:
1. In three seconds, what does a person take away? Is that the answer to their question at this moment?
2. Does the exception (the planted issue when it is in the data, or the record that needs a person) stand out, with its figures?
3. Is it polished and specific to this organisation's work, or dull, generic, a wall of data?
4. Does it fit: nothing clipped, overlapping, cramped or misaligned; readable in light and dark; the next step obvious?
5. Does full screen add the detail a person would look for next?
"must": only what would embarrass the presenter or mislead the people watching — the answer or the exception not visible inline,
figures that contradict the data, clipped or overlapping text, unreadable text, a broken layout, a dull wall of data, no next
step. Never ask for records, people or system figures that are not in the data above. "should": polish. Be specific: what to
change and where. Call save_review.`,
    images: pick.map((s) => ({ data: s.png.toString('base64'), mimeType: 'image/png', name: `${s.name}.png` })),
    tools: [tool],
    until: () => (saved ? undefined : 'Call save_review now.'),
    maxTurns: 2,
  });
  return saved;
}

/** The reviewer for the screenshots: the person's reviewer (another family than the author by default), able to read images. */
async function visionReviewer(user: User, author: string): Promise<string | undefined> {
  const chosen = await chooseReviewer(user, author);
  if (!chosen) return undefined;
  const models = await listModels(await githubToken(user));
  if (models.find((m) => m.id === chosen)?.vision) return chosen;
  return models.find((m) => m.vision && m.id !== author && familyOf(m.id) !== familyOf(author))?.id ?? models.find((m) => m.vision && m.id !== author)?.id;
}

/* ---------- one view ---------- */

const AppArgs = z.object({
  js: z.string().min(1).describe('The script: it calls app.render(fn) and uses only the SDK (app).'),
  css: z.string().optional().describe('Styles of its own, only if needed, using the design system variables.'),
  expects: z.array(z.string()).max(6).default([]).describe('2-5 short strings the inline view shows at a glance, exactly as rendered.'),
  idea: z.string().optional().describe('The design idea in one sentence.'),
});

type Designed = { app?: ViewApp; problems: string[]; review?: ViewReview };

/** Proves a view's app with the server's data: the static checks, then the browser. */
async function prove(browser: Browser, server: DemoServer, view: AppView, app: Pick<ViewApp, 'js' | 'css' | 'expects'>): Promise<{ problems: string[]; proof?: Proof }> {
  const stat = appProblems(app, server.tools);
  if (stat.length) return { problems: stat };
  const v = normalizeView(view);
  const opener = server.tools.find((t) => t.name === v.tools[0]);
  if (!opener) return { problems: [`The view's tool ${v.tools[0]} is not on the server.`] };
  const commit = (v.blocks as Block[]).find((b) => b.kind === 'review' && b.commit?.tool)?.commit?.tool;
  const proof = await proveView(browser, {
    html: renderApp(server, view, app), opener, args: opener.example ?? {}, tools: server.tools, data: server.seed, purpose: v.purpose,
    expects: app.expects, ...(commit ? { commit } : {}), locale: server.locale ?? DEFAULT_LOCALE,
  });
  return { problems: proof.problems, proof };
}

/** Has the model write one view's app, proving each save, with the visual review once it works. */
async function designOne(o: { user: User; model: string; reviewer?: string; browser: Browser; server: DemoServer; view: AppView; kit?: DemoKit; story: string; instruction?: string; say: Progress }): Promise<Designed> {
  const { server, view, browser } = o;
  const v = normalizeView(view);
  const opener = server.tools.find((t) => t.name === v.tools[0]);
  if (!opener) return { problems: [`The view's tool ${v.tools[0]} is not on the server.`] };
  const args = opener.example ?? {};
  let result: unknown;
  try { result = execute(opener, JSON.parse(JSON.stringify(server.seed)), args).result; }
  catch (error) { return { problems: [`${opener.name}'s example call fails: ${(error as Error).message}`] }; }
  const planted = plantedNote(o.kit, result);
  const look = (shots: Shot[]) => reviewShots(o.user, o.reviewer!, { story: o.story, planted, data: sample(result, 3_000), view, shots }).catch((error) => {
    console.warn(`[views] ${v.id} review failed: ${(error as Error).message}`);
    return undefined;
  });

  let attempts = 0;
  let passing: (ViewApp & { proof: Proof }) | undefined;
  let review: ViewReview | undefined;
  let reviewed = false;
  let done = false;
  let last: string[] = [];
  const label = `“${v.title}”`;
  const save = structuredTool('save_view_app', 'Save the view: its script, optional styles and what it shows at a glance. It is checked, run in a browser and looked at by a designer; fix what it reports and call it again.', AppArgs, async (a) => {
    if (done) return 'The view is already saved.';
    if (attempts >= APP_ATTEMPTS) return 'Stop: no more attempts.';
    attempts++;
    o.say(`Checking ${label} in a browser`);
    const app = { js: a.js, ...(a.css?.trim() ? { css: a.css } : {}), expects: a.expects.filter(Boolean) };
    const checked = await prove(browser, server, view, app);
    if (checked.problems.length) {
      last = checked.problems;
      console.log(`[views] ${v.id} attempt ${attempts}: ${checked.problems.length} problems\n${checked.problems.slice(0, 12).join('\n')}`);
      o.say(`Fixing ${checked.problems.length} problem${checked.problems.length === 1 ? '' : 's'} in ${label}`);
      return `Not saved (attempt ${attempts} of ${APP_ATTEMPTS}). Fix these and call save_view_app again with the whole script:\n${checked.problems.slice(0, 16).map((p) => `- ${p}`).join('\n')}`;
    }
    passing = { ...app, calls: toolsCalled(app.js), model: o.model, at: new Date().toISOString(), proof: checked.proof! };
    last = [];
    if (o.reviewer && reviewed) {
      // After the fixes the review is asked again, for the record only.
      o.say(`A second model is looking at ${label} again`);
      review = (await look(checked.proof!.shots)) ?? review;
    }
    if (o.reviewer && !reviewed) {
      reviewed = true;
      o.say(`A second model is looking at ${label}`);
      review = await look(checked.proof!.shots);
      if (review?.must.length && attempts < APP_ATTEMPTS) {
        console.log(`[views] ${v.id} review (${review.verdict}): ${review.must.join(' | ')}`);
        o.say(`Improving ${label} after the review`);
        return `It works in the browser, and it is kept. A designer looked at the screenshots and saw: "${review.glance}" (${review.verdict}). Before it is final, fix these, keeping everything that passes, and call save_view_app again with the whole script:\n${review.must.map((p) => `- ${p}`).join('\n')}${review.should.length ? `\nIf you can, also:\n${review.should.map((p) => `- ${p}`).join('\n')}` : ''}`;
      }
    }
    done = true;
    return `Saved.${review ? ` The designer's verdict: ${review.verdict}.` : ''}`;
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), VIEW_MINUTES * 60_000);
  try {
    await runAgent({
      user: o.user, model: o.model, effort: 'high', signal: controller.signal, idleMs: 8 * 60_000,
      system: AUTHOR_SYSTEM,
      prompt: authorPrompt({ server, view, tool: opener, args, result, story: o.story, planted, instruction: o.instruction, previous: view.app }),
      tools: [save],
      until: () => (done || attempts >= APP_ATTEMPTS ? undefined : passing ? 'Call save_view_app now with the designer\'s fixes.' : 'Call save_view_app now with the whole script, fixing what it reported.'),
      maxTurns: 4,
    });
  } catch (error) {
    if (!passing) return { problems: [...last, `The model stopped: ${(error as Error).message}`] };
  } finally {
    clearTimeout(timer);
  }
  if (!passing) return { problems: last.length ? last : ['The model did not save the view.'] };
  const { proof: _proof, ...app } = passing;
  if (review) app.review = { model: review.model, verdict: review.verdict, notes: [...review.must, ...review.should] };
  return { app, problems: [], ...(review ? { review } : {}) };
}

/* ---------- every view of a server ---------- */

/** Runs work for each item, a few at a time. */
async function pool<T, R>(items: T[], size: number, work: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await work(items[i]!, i); }
  }));
  return out;
}

/**
 * Designs an app for every view of a server, for the workshop's storyline, and returns the views: each with its proven app, or with
 * its blocks and the reason it falls back. A view whose new design fails keeps the app it had when that still passes with the
 * current data. In demo mode, or where no Chromium can prove them, views keep their blocks.
 */
export async function designViewApps(o: {
  user: User; model: string; server: DemoServer; views: AppView[]; workshop: Pick<Workshop, 'context' | 'demoKit' | 'case' | 'suggestions'>; instruction?: string; say: Progress;
}): Promise<AppView[]> {
  if (!o.views.length) return o.views;
  // Demo mode has no model: its views keep their blocks.
  if (isDemo()) return o.views;
  const available = proofAvailable();
  if (!available.ok) return o.views.map((v) => (v.app ? v : withoutApp(v, available.reason)));
  const reviewer = await visionReviewer(o.user, o.model).catch(() => undefined);
  o.say(`Designing ${o.views.length} view${o.views.length === 1 ? '' : 's'} for the chat`);
  return withProofBrowser((browser) => pool(o.views, CONCURRENCY, async (view) => {
    const v = normalizeView(view);
    const story = storyFor(o.workshop, view, v.tools[0] ?? '');
    let designed: Designed;
    try {
      designed = await designOne({ user: o.user, model: o.model, reviewer, browser, server: o.server, view, kit: o.workshop.demoKit, story, instruction: o.instruction, say: o.say });
    } catch (error) {
      designed = { problems: [`The design failed: ${(error as Error).message}`] };
    }
    if (designed.app) {
      o.say(`“${v.title}” is ready`);
      const { fallback: _fallback, ...rest } = view;
      return { ...rest, app: designed.app };
    }
    // The app it had still works with this data: keep it rather than fall back.
    if (view.app && !(await prove(browser, o.server, view, view.app).catch(() => ({ problems: ['failed'] }))).problems.length) {
      o.say(`“${v.title}” keeps its current design`);
      return view;
    }
    o.say(`“${v.title}” uses the standard layout`);
    return withoutApp(view, `The designed view did not pass its checks: ${designed.problems.slice(0, 3).join(' ')}`.slice(0, 600));
  }));
}

/** A view drawn from its blocks, saying why. */
function withoutApp(view: AppView, reason: string): AppView {
  const { app: _app, ...rest } = view;
  return { ...rest, fallback: reason };
}
