import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { parse as parseYaml } from 'yaml';
import { repoPath } from '../env';
import { translate, type MessageKey, type Vars } from '../i18n/translate';
import { assetBytes, ASSET_TYPES, isBinary } from './assets';
import { cardProblems } from './cards';
import { isKitCopy } from './kit';

const run = promisify(execFile);

/** The longest a SKILL.md may be, in characters; a longer one is an error. */
export const SKILL_MD_LIMIT = 20_000;
/** The most files a skill may carry beside SKILL.md, not counting its dev/ files; more is an error. */
export const COMPANION_LIMIT = 19;
const ALLOWED = /\.(md|markdown|txt|json|ya?ml|csv|tsv|html?|xml|svg|py|mjs|docx|xlsx|pptx|pdf|png|jpe?g|gif)$/i;

/** One check finding: a catalogue key and its values, so the studio can show it in the user's language. */
export type CheckIssue = { level: 'error' | 'warning'; key: MessageKey; vars?: Vars };
/** `errors` and `warnings` are English (the model reads them); `issues` carries the same findings for display. */
export type CheckReport = { errors: string[]; warnings: string[]; issues?: CheckIssue[]; chars: number; files: number; name?: string; description?: string };

/** A SKILL.md's front matter read as YAML, and the body after it; front matter that is missing or unreadable comes back as a problem. */
export function frontMatter(skillMd: string): { data: Record<string, unknown> | null; body: string; error?: string; problem?: { key: MessageKey; vars?: Vars } } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(skillMd);
  if (!m) return { data: null, body: skillMd, error: english('check.noFrontMatter'), problem: { key: 'check.noFrontMatter' } };
  try {
    const data = parseYaml(m[1]) as Record<string, unknown>;
    return { data: data && typeof data === 'object' ? data : null, body: skillMd.slice(m[0].length) };
  } catch (error) {
    const vars = { error: (error as Error).message.split('\n')[0] };
    return { data: null, body: skillMd.slice(m[0].length), error: english('check.badFrontMatter', vars), problem: { key: 'check.badFrontMatter', vars } };
  }
}

/** What a skill does, in its own words: its description up to the trigger phrases ("Use when …"), or the whole of it. */
export function describedAs(skillMd: string): string | undefined {
  const raw = frontMatter(skillMd).data?.description;
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const text = raw.replace(/\s+/g, ' ').trim();
  const cut = text.search(/(?<=[.!?])\s+(?:Use (?:it |this(?: skill)? )?(?:when|for)\b|Triggers?:)/);
  return (cut > 40 ? text.slice(0, cut) : text).trim();
}

const english = (key: MessageKey, vars?: Vars) => translate({}, 'en-GB', key, vars);

let python: string | null | undefined;
/** The command that runs Python 3 here (python3, else python), found once; null when there is none. */
export async function pythonCommand(): Promise<string | null> {
  if (python !== undefined) return python;
  for (const candidate of ['python3', 'python']) {
    try { await run(candidate, ['-c', 'import ast'], { timeout: 10_000 }); return (python = candidate); } catch { /* next */ }
  }
  return (python = null);
}

async function syntaxProblems(files: Map<string, string>): Promise<{ path: string; detail: string }[]> {
  // The Studio's own kit files are known good: only what the author wrote is parsed.
  const scripts = [...files].filter(([p, b]) => /\.(py|mjs)$/i.test(p) && !isKitCopy(p, b));
  if (!scripts.length) return [];
  const dir = await mkdtemp(path.join(tmpdir(), 'studio-check-'));
  const problems: { path: string; detail: string }[] = [];
  try {
    const py = await pythonCommand();
    for (const [p, body] of scripts) {
      const file = path.join(dir, p.replace(/[\\/]/g, '__'));
      await writeFile(file, body, 'utf8');
      try {
        // Parse only: ast.parse never executes the script.
        if (p.endsWith('.py') && py) await run(py, ['-c', 'import ast,sys; ast.parse(open(sys.argv[1], encoding="utf-8").read(), sys.argv[1])', file], { timeout: 20_000 });
        if (p.endsWith('.mjs')) await run(process.execPath, ['--check', file], { timeout: 20_000 });
      } catch (error) {
        const detail = String((error as { stderr?: string }).stderr || (error as Error).message).split('\n').filter((l) => /Error|line \d+/.test(l)).slice(-2).join(' ').replace(file, p);
        problems.push({ path: p, detail: detail.slice(0, 300) });
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  return problems;
}

/** "Use when…" in the languages the studio writes in, or quoted phrases people say. */
const SAYS_WHEN = /use (it |this skill )?when|utilis(?:er|ez|e)\b[^.]{0,60}\b(?:quand\b|lorsqu(?:e\b|['’])|si\b)|(?:^|[^a-záéíóúñ])(?:[úu]sa(?:la|lo)?|usar|util[ií]za(?:r|la|lo)?)(?![a-záéíóúñ])[^.]{0,60}\bcuando\b|\b(?:verwend|nutz|einsetz|benutz|anwend)\w*\b[^.]{0,60}\b(?:wenn|sobald|falls)\b|\b(?:wenn|sobald)\b[^.]{0,80}\b(?:verwend|nutz|einsetz|benutz|anwend)|\b(?:usa(?:la|lo|re)?|utilizza(?:la|lo|re)?|impiega(?:re)?)\b[^.]{0,60}\bquando\b|\bquando\b[^.]{0,80}\b(?:usa|utilizza|impiega)|ときに使|場合に使|際に使|使用する|用于|使用场景|时使用|["“„«»「『][^"”“»«」』]{3,}["”“»«」』]/i;
/** Required sections, matched on headings in any of the studio's languages. */
const SECTIONS: [MessageKey, RegExp][] = [
  ['check.noWhen', /^#+ .*(when (to|not)|quand|lorsque|cu[aá]ndo|wann|einsatz|anwendung|タイミング|とき|場面|いつ|何时|时机|场景)/im],
  ['check.noWorkflow', /^#+ .*(workflow|steps|step sequence|procedure|flux|[ée]tapes|proc[ée]dure|d[ée]roul|marche [àa] suivre|processus|flujo|pasos|procedimiento|proceso|ablauf|schritte|vorgehen|verfahren|prozess|flusso|procedura|passaggi|passi|fasi|processo|ワークフロー|手順|ステップ|流れ|工作流|步骤|流程)/im],
  ['check.noOutputs', /^#+ .*(output|sortie|livrable|r[ée]sultat|salida|resultado|entregable|ausgabe|ergebnis|liefer|risultat|uscit|deliverable|prodott|出力|成果物|输出|产出|交付)/im],
  ['check.noGuardrails', /^#+ .*(guardrail|human review|garde-fou|revue humaine|contr[ôo]le humain|salvaguarda|barrera|revisi[óo]n humana|leitplank|schutzma[ßs]|menschliche|prüfung durch|freigabe|salvaguardi|revisione umana|controllo umano|tutel|limiti|ガードレール|レビュー|护栏|人工审核|人工复核|防护)/im],
  ['check.noRunRecord', /run record|journal d.ex[ée]cution|registre d.ex[ée]cution|compte rendu d.ex[ée]cution|registro de (la )?ejecuci[óo]n|(?:ausführungs|durchlauf|lauf)(?:protokoll|nachweis|bericht)|protokoll (?:der|des|zur) (?:ausführung|durchlauf|lauf)|(?:registro|resoconto|verbale|log|riepilogo)\s+d(?:i|ell['’]|ella|elle)\s?esecuzion|実行記録|実行ログ|运行记录|执行记录/i],
];

/** How a skill is held to the Cowork experience frame: required while it is forged, advised when it is checked later, off for other targets. */
export type FrameMode = 'require' | 'advise' | 'off';
/**
 * How a check holds the skill to the Cowork experience frame (not at all when it is not said), and whether it is an Autopilot's skill,
 * which runs on its own: it carries its profile and never asks a question mid-run.
 */
export type CheckOptions = { frame?: FrameMode; autopilot?: boolean };
/** Where an Autopilot's skill keeps its profile: when it runs, what it remembers, its approval points, its identity and permissions. */
export const AUTOPILOT_PROFILE = 'autopilot.md';

/** Deterministic checks of a whole skill package (paths relative to the skill folder). */
export async function checkSkill(files: Map<string, string>, o: CheckOptions = {}): Promise<CheckReport> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const issues: CheckIssue[] = [];
  const add = (level: CheckIssue['level'], key: MessageKey, vars?: Vars) => {
    issues.push({ level, key, ...(vars ? { vars } : {}) });
    (level === 'error' ? errors : warnings).push(english(key, vars));
  };
  const skill = files.get('SKILL.md');
  if (!skill) { add('error', 'check.missingSkill'); return { errors, warnings, issues, chars: 0, files: files.size }; }
  const chars = skill.length;
  if (chars > SKILL_MD_LIMIT) add('error', 'check.tooLong', { chars });

  const fm = frontMatter(skill);
  if (fm.problem) add('error', fm.problem.key, fm.problem.vars);
  const name = typeof fm.data?.name === 'string' ? fm.data.name : undefined;
  const description = typeof fm.data?.description === 'string' ? fm.data.description.trim() : undefined;
  if (!name) add('error', 'check.noName');
  else if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64) add('error', 'check.badName', { name });
  if (!description) add('error', 'check.noDescription');
  else if (description.length > 1024) add('error', 'check.descriptionLong', { count: description.length });
  else if (!SAYS_WHEN.test(description)) add('warning', 'check.descriptionWhen');
  const extra = Object.keys(fm.data ?? {}).filter((k) => !['name', 'description', 'license', 'metadata', 'compatibility'].includes(k));
  if (extra.length) add('warning', 'check.extraFields', { fields: extra.join(', ') });

  const companions = [...files.keys()].filter((p) => p !== 'SKILL.md' && !p.startsWith('dev/'));
  if (companions.length > COMPANION_LIMIT) add('error', 'check.tooManyFiles', { count: companions.length });
  let total = 0;
  for (const p of [...files.keys()]) {
    const body = files.get(p)!;
    const binary = isBinary(body);
    const bytes = binary ? assetBytes(body) : Buffer.byteLength(body, 'utf8');
    total += p.startsWith('dev/') ? 0 : bytes;
    if (p.split('/').some((part) => part.startsWith('.'))) add('error', 'check.hidden', { path: p });
    if (!/^[A-Za-z0-9 ._\-/!()]+$/.test(p)) add('error', 'check.badChars', { path: p });
    if (/\.(css|js)$/i.test(p)) add('error', 'check.cssJs', { path: p });
    else if (p !== 'SKILL.md' && !ALLOWED.test(p) && !(binary && ASSET_TYPES.test(p))) add('warning', 'check.unusualType', { path: p });
    if (bytes > 5 * 1024 * 1024) add('error', 'check.fileTooLarge', { path: p });
    if (binary) continue;
    if (p.endsWith('.json')) { try { JSON.parse(body); } catch (error) { add('error', 'check.badJson', { path: p, error: (error as Error).message.slice(0, 120) }); } }
    if (/\.ya?ml$/.test(p)) { try { parseYaml(body); } catch (error) { add('error', 'check.badYaml', { path: p, error: (error as Error).message.split('\n')[0] }); } }
    if (!body.trim()) add('error', 'check.emptyFile', { path: p });
  }
  if (total > 10 * 1024 * 1024) add('error', 'check.packageTooLarge');

  // Every link from SKILL.md resolves; every companion is introduced in SKILL.md.
  const linked = new Set<string>();
  for (const m of skill.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)) {
    const target = m[1].replace(/^\.\//, '');
    if (/^[a-z]+:/i.test(target)) continue;
    linked.add(target);
    if (!files.has(target)) add('error', 'check.brokenLink', { target });
  }
  for (const m of skill.matchAll(/`((?:references|scripts|assets|schemas|examples|templates|data)\/[^`\s]+)`/g)) {
    linked.add(m[1]);
    if (!files.has(m[1]) && !m[1].includes('<')) add('warning', 'check.missingMention', { path: m[1] });
  }
  for (const p of companions) {
    if (!linked.has(p) && !skill.includes(p)) add('warning', 'check.unmentioned', { path: p });
  }

  for (const [needle, label] of [[/\bfacilitator\b/i, 'facilitator'], [/ask the room/i, '"ask the room"'], [/\bcanvas node/i, 'canvas nodes'], [/\bworkshop evidence\b/i, 'workshop evidence']] as const) {
    if (needle.test(skill)) add('warning', 'check.workshopLanguage', { label });
  }
  for (const [key, re] of SECTIONS) if (!re.test(skill)) add('warning', key);
  if (![...files.keys()].some((p) => p.startsWith('dev/'))) add('warning', 'check.noEvals');

  for (const problem of await syntaxProblems(files)) add('error', 'check.syntax', { path: problem.path, detail: problem.detail });
  if (o.frame && o.frame !== 'off') await frameChecks(files, skill, fm.data, o.frame === 'require' ? 'error' : 'warning', add);
  if (o.autopilot) {
    if (!files.has(AUTOPILOT_PROFILE)) add('warning', 'check.autopilotProfile');
    if (/\bAskUserQuestion\b/.test(skill)) add('error', 'check.autopilotQuestion');
  }
  return { errors, warnings, issues, chars, files: companions.length, name, description };
}

/**
 * The Cowork experience frame (config/authoring/experience-frame.md): the welcome card, the one question, the silent set-up, the files
 * built by the output kit and published, the result card, the made-up sample files and the model of a run on them. Each is checked by
 * what does not change with the skill's language: tool names and file paths.
 */
async function frameChecks(files: Map<string, string>, skill: string, data: Record<string, unknown> | null, level: CheckIssue['level'],
  add: (level: CheckIssue['level'], key: MessageKey, vars?: Vars) => void): Promise<void> {
  const welcome = files.get(WELCOME_CARD);
  if (welcome === undefined) add(level, 'check.frameWelcome', { problem: 'it is not in the package' });
  else {
    let card: unknown;
    try { card = JSON.parse(welcome); } catch { card = undefined; }
    const problems = card === undefined ? ['it is not valid JSON'] : cardProblems(card, { welcome: true });
    if (problems.length) add(level, 'check.frameWelcome', { problem: problems.slice(0, 3).join('; ') });
  }
  if (!/\brender_ui\b/.test(skill)) add(level, 'check.frameRender');
  if (!/\bAskUserQuestion\b/.test(skill)) add(level, 'check.frameQuestion');
  if (!/\bCopyArtifact\b/.test(skill)) add(level, 'check.framePublish');
  if (!/result-card\.json/.test(skill)) add(level, 'check.frameResult');
  if (!/cwkit\.py\s+build\b/.test(skill)) add(level, 'check.frameKit');
  if (!/\/mnt\/user-config\/skills\//.test(skill)) add(level, 'check.frameSetup');
  const samples = files.get(SAMPLE_FILES);
  const sampleIssue = samples === undefined ? 'it is not in the package' : sampleProblems(samples)[0];
  if (sampleIssue) add(level, 'check.frameSamples', { problem: sampleIssue });
  const model = files.get(PACK_MODEL);
  if (model === undefined) add(level, 'check.framePackModel');
  else {
    const problems = EMAIL.test(model) ? ['it holds an email address; name roles, never addresses.'] : await kitCheck(model);
    if (problems.length) add(level, 'check.packModel', { problem: problems.slice(0, 4).join(' ') });
  }
  const meta = data?.metadata as Record<string, unknown> | undefined;
  if (!meta || typeof meta.icon !== 'string' || typeof meta.category !== 'string') add('warning', 'check.frameMetadata');
}

/** Where a skill package keeps its welcome card. */
export const WELCOME_CARD = 'references/welcome-card.json';
/** Where a skill package describes its made-up sample files, from which scripts/sample_files.py writes them. */
export const SAMPLE_FILES = 'assets/sample-files.json';
/** Where a skill package keeps the model of a run on its sample files, which the output kit checks. */
export const PACK_MODEL = 'examples/pack-model.json';
const SAMPLE_KINDS = new Set(['xlsx', 'csv', 'docx', 'md', 'eml']);
/** An email address: a package to share names roles, never people (lib/export/scenario.ts refuses one at export). */
const EMAIL = /[A-Za-z0-9._%+-]@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;

/** What is wrong with a skill's made-up sample files (assets/sample-files.json, as scripts/sample_files.py reads it); empty when nothing is. */
export function sampleProblems(text: string): string[] {
  let spec: { documents?: unknown };
  try { spec = JSON.parse(text) as { documents?: unknown }; } catch (error) { return [`it is not valid JSON (${(error as Error).message.slice(0, 80)})`]; }
  if (Buffer.byteLength(text, 'utf8') > 160 * 1024) return ['it is larger than 160 KB; keep the sample to the rows the checks need'];
  const docs = Array.isArray(spec?.documents) ? spec.documents as Record<string, unknown>[] : [];
  if (!docs.length) return ['it needs at least one document'];
  const problems: string[] = [];
  if (EMAIL.test(text)) problems.push('it holds an email address: name roles in "from" and "to" (the script makes example.com addresses), never an address');
  const names = new Set<string>();
  for (const [i, d] of docs.entries()) {
    const file = typeof d?.file === 'string' ? d.file.trim() : '';
    const kind = String(d?.kind ?? file.split('.').pop() ?? '').toLowerCase();
    const at = file || `documents[${i}]`;
    if (!file || /[\\/:*?"<>|]/.test(file) || file.startsWith('.')) problems.push(`${at}: needs a plain file name`);
    else if (!SAMPLE_KINDS.has(kind) || !file.toLowerCase().endsWith(`.${kind}`)) problems.push(`${at}: kind must be xlsx, csv, docx, md or eml and match the file name`);
    if (names.has(file.toLowerCase())) problems.push(`${at}: the name is used twice`);
    names.add(file.toLowerCase());
    if (kind === 'xlsx' || kind === 'csv') {
      const sheets = Array.isArray(d.sheets) ? d.sheets as { columns?: unknown; rows?: unknown }[] : [];
      if (!sheets.length) problems.push(`${at}: needs sheets with columns and rows`);
      for (const s of sheets) {
        const cols = Array.isArray(s?.columns) ? s.columns.length : 0;
        if (!cols || !Array.isArray(s?.rows) || !s.rows.length) { problems.push(`${at}: every sheet needs columns and at least one row`); break; }
        if ((s.rows as unknown[]).some((r) => !Array.isArray(r) || r.length > cols)) { problems.push(`${at}: every row is a list no longer than the columns`); break; }
      }
    } else if (SAMPLE_KINDS.has(kind)) {
      if (!Array.isArray(d.blocks) || !d.blocks.length) problems.push(`${at}: needs blocks (heading, paragraph, bullets or table)`);
      if (kind === 'eml' && (!d.mail || typeof (d.mail as { subject?: unknown }).subject !== 'string')) problems.push(`${at}: an email needs mail with from, to and subject`);
    }
  }
  return problems.slice(0, 5);
}

/** The output kit's own check of a PACK MODEL (config/authoring/kit/cwkit.py check): the Studio's trusted script reads it as data. */
async function kitCheck(model: string): Promise<string[]> {
  try { JSON.parse(model); } catch { return []; }
  const py = await pythonCommand();
  if (!py) return [];
  const dir = await mkdtemp(path.join(tmpdir(), 'studio-kit-'));
  try {
    const file = path.join(dir, 'pack-model.json');
    await writeFile(file, model, 'utf8');
    const out = await run(py, [repoPath('config', 'authoring', 'kit', 'cwkit.py'), 'check', file], { timeout: 30_000 })
      .then((r) => r.stdout, (error: { stdout?: string }) => error.stdout ?? '');
    return String(out).split('\n').map((l) => l.trim()).filter((l) => l.startsWith('Error:')).map((l) => l.slice(7).trim());
  } catch {
    return [];
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/**
 * Findings people see as warnings, but that the author must fix before finishing: a companion file SKILL.md never
 * mentions is a file the agent never reads (Cowork: every companion is referenced from SKILL.md with when to read it).
 */
const AUTHOR_MUST_FIX = new Set<MessageKey>(['check.unmentioned']);

/** Everything the author must fix before finishing: every error, and the warnings above (in English, for the model). */
export function mustFix(report: CheckReport): string[] {
  return [...report.errors, ...(report.issues ?? []).filter((i) => i.level === 'warning' && AUTHOR_MUST_FIX.has(i.key)).map((i) => english(i.key, i.vars))];
}

/** The findings as the model reads them: what it must fix before it finishes, notes it may leave, and what to do next. */
export function formatReport(report: CheckReport): string {
  const blocking = mustFix(report);
  const notes = report.warnings.filter((w) => !blocking.includes(w));
  if (!blocking.length && !notes.length) return `All checks passed. SKILL.md ${report.chars.toLocaleString('en-GB')} characters, ${report.files} companion files. Call finish now.`;
  const unread = (report.issues ?? []).some((i) => i.key === 'check.unmentioned');
  return [
    blocking.length ? `MUST FIX before finish:\n${blocking.map((e) => `- ${e}`).join('\n')}` : 'Nothing to fix.',
    unread ? 'For each file SKILL.md never mentions: link it from SKILL.md at the step where it is used, saying when to read or run it (for example "Run [scripts/x.py](scripts/x.py) to …" or "Read [references/y.md](references/y.md) before …"), or delete it if the skill does not need it.' : '',
    notes.length ? `Notes (optional — fix only a quick, material one in the same edit; do not check again for notes):\n${notes.map((w) => `- ${w}`).join('\n')}` : '',
    `SKILL.md ${report.chars.toLocaleString('en-GB')} characters; ${report.files} companion files.`,
    blocking.length ? 'Fix every item in one round of edits, then run check_skill once more.' : 'Call finish now.',
  ].filter(Boolean).join('\n\n');
}
