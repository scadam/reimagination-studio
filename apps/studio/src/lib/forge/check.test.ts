import { execFileSync } from 'node:child_process';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { guide } from '../guide';
import { checkedAsset } from './approved';
import { welcomeCard } from './cards';
import { checkSkill, describedAs, formatReport, mustFix, sampleProblems } from './check';
import { kitFiles } from './kit';

it('preserves an approved Office template but rejects embedded content, external references and author details', async () => {
  const doc = new JSZip().file('[Content_Types].xml', '<Types/>').file('word/document.xml', '<document/>').file('_rels/.rels', '<Relationships/>');
  const bytes = () => doc.generateAsync({ type: 'nodebuffer' });
  const clean = await bytes();
  expect(await checkedAsset('brief.docx', clean, 'template')).toEqual(clean);
  await expect(checkedAsset('brief.xlsx', clean, 'template')).rejects.toThrow('not a valid Office template');
  doc.file('word/_rels/document.xml.rels', '<Relationship TargetMode="External"/>');
  await expect(checkedAsset('brief.docx', await bytes(), 'template')).rejects.toThrow('external links');
  doc.remove('word/_rels/document.xml.rels').file('docProps/core.xml', '<dc:creator>Example</dc:creator>');
  await expect(checkedAsset('brief.docx', await bytes(), 'template')).rejects.toThrow('author metadata');
  doc.remove('docProps/core.xml').file('word/embeddings/object.bin', 'not a template asset');
  await expect(checkedAsset('brief.docx', await bytes(), 'template')).rejects.toThrow('embedded content');
});

const pythonAvailable = ['python3', 'python'].some((p) => { try { execFileSync(p, ['-c', 'import ast'], { stdio: 'ignore' }); return true; } catch { return false; } });

const skill = (body: string, description = 'Drafts briefs. Use when the user asks to "draft a brief".') =>
  `---\nname: draft-brief\ndescription: ${JSON.stringify(description)}\nmetadata:\n  version: "1.0.0"\n---\n\n${body}`;

const good = skill(`# Draft brief

## When to use and when not to use
Use for briefs.

## Workflow
1. Read [references/rules.md](references/rules.md) before drafting.

## Outputs
A Word brief.

## Human review and guardrails
The planner decides.

## Run record
Credits blank.
`);

describe('checkSkill', () => {
  it('passes a well-formed package', async () => {
    const report = await checkSkill(new Map([['SKILL.md', good], ['references/rules.md', '# Rules'], ['dev/eval-cases.md', '# Cases']]));
    expect(report.errors).toEqual([]);
    expect(report.name).toBe('draft-brief');
    expect(report.files).toBe(1);
  });

  it('enforces the 20,000 character SKILL.md limit including front matter', async () => {
    const report = await checkSkill(new Map([['SKILL.md', good + 'x'.repeat(20_000)], ['references/rules.md', '# Rules']]));
    expect(report.errors.join(' ')).toMatch(/20,000/);
  });

  it('refuses css/js files, broken links, bad names and too many companions', async () => {
    const files = new Map([['SKILL.md', good.replace('name: draft-brief', 'name: Draft_Brief')], ['assets/style.css', 'body{}']]);
    for (let i = 0; i < 20; i++) files.set(`references/r${i}.md`, '# r');
    const report = await checkSkill(files);
    const text = report.errors.join(' ');
    expect(text).toMatch(/kebab-case/);
    expect(text).toMatch(/\.css or \.js/);
    expect(text).toMatch(/references\/rules\.md, which is not in the package/);
    expect(text).toMatch(/companion files/);
  });

  it('reports invalid JSON and unreferenced companions', async () => {
    const report = await checkSkill(new Map([['SKILL.md', good], ['references/rules.md', '# Rules'], ['schemas/x.json', '{bad']]));
    expect(report.errors.join(' ')).toMatch(/invalid JSON/);
    expect(report.warnings.join(' ')).toMatch(/schemas\/x\.json is never mentioned/);
  });

  it('holds an Autopilot’s skill to its own rules: its profile, and no question mid-run', async () => {
    const files = new Map([['SKILL.md', good], ['references/rules.md', '# Rules']]);
    const plain = await checkSkill(files, { autopilot: true });
    expect(plain.issues?.map((i) => i.key)).toContain('check.autopilotProfile');
    expect(plain.errors).toEqual([]);
    const asks = await checkSkill(new Map([...files, ['SKILL.md', good.replace('The planner decides.', 'Ask with AskUserQuestion which file to use. The planner decides.')], ['autopilot.md', '# Profile']]), { autopilot: true });
    expect(asks.issues?.filter((i) => i.level === 'error').map((i) => i.key)).toEqual(['check.autopilotQuestion']);
    expect(asks.warnings.join(' ')).not.toMatch(/autopilot\.md is missing/);
    // A Cowork skill may ask its one question.
    expect((await checkSkill(new Map([...files, ['SKILL.md', good.replace('The planner decides.', 'Ask with AskUserQuestion.')]]))).errors).toEqual([]);
  });

  it('does not let the author finish while a companion file is never mentioned', async () => {
    // A refine that adds an interactive HTML command centre but never wires the new files into SKILL.md.
    const added = new Map([
      ['SKILL.md', good], ['references/rules.md', '# Rules'], ['dev/eval-cases.md', '# Cases'],
      ['assets/operating-brief-command-centre.html', '<!doctype html><title>Command centre</title>'],
      ['scripts/render_command_centre.py', 'print("ok")\n'],
      ['schemas/brief-data.schema.json', '{"type":"object"}'],
    ]);
    const before = await checkSkill(added);
    expect(before.errors).toEqual([]);
    // People see these as warnings; the author must fix them before finish.
    expect(before.warnings.filter((w) => /never mentioned/.test(w))).toHaveLength(3);
    expect(mustFix(before)).toHaveLength(3);
    const told = formatReport(before);
    expect(told).toMatch(/^MUST FIX before finish:/);
    expect(told).toContain('scripts/render_command_centre.py is never mentioned');
    expect(told).toMatch(/link it from SKILL\.md at the step where it is used/);
    expect(told).not.toMatch(/Call finish now/);

    const wired = new Map(added).set('SKILL.md', good.replace('A Word brief.',
      'A Word brief, and an interactive command centre: fill [schemas/brief-data.schema.json](schemas/brief-data.schema.json), ' +
      'then run [scripts/render_command_centre.py](scripts/render_command_centre.py), which fills ' +
      '[assets/operating-brief-command-centre.html](assets/operating-brief-command-centre.html).'));
    const after = await checkSkill(wired);
    expect(mustFix(after)).toEqual([]);
    expect(formatReport(after)).toMatch(/Call finish now/);
  });

  it('keeps optional notes optional for the author', async () => {
    const report = await checkSkill(new Map([['SKILL.md', good.replace('## Run record\nCredits blank.\n', '')], ['references/rules.md', '# Rules'], ['dev/eval-cases.md', '# Cases']]));
    expect(report.warnings.join(' ')).toMatch(/run record/i);
    expect(mustFix(report)).toEqual([]);
    expect(formatReport(report)).toMatch(/Notes \(optional/);
    expect(formatReport(report)).toMatch(/Call finish now/);
  });

  it('checks script syntax without running it', async () => {
    const report = await checkSkill(new Map([['SKILL.md', good.replace('Credits blank.', 'Run `scripts/calc.mjs`.')], ['references/rules.md', '# Rules'], ['scripts/calc.mjs', 'export function run( {']]));
    expect(report.errors.join(' ')).toMatch(/calc\.mjs: syntax error/);
  });

  it('returns findings as catalogue keys so the studio can show them in any language', async () => {
    const report = await checkSkill(new Map([['SKILL.md', good + 'x'.repeat(20_000)], ['references/rules.md', '# Rules']]));
    expect(report.issues).toContainEqual(expect.objectContaining({ level: 'error', key: 'check.tooLong' }));
    expect(report.issues).toContainEqual({ level: 'warning', key: 'check.noEvals' });
    expect(report.issues!.filter((i) => i.level === 'error')).toHaveLength(report.errors.length);
  });

  it('accepts headings and "when to use" wording in French and Japanese', async () => {
    const fr = skill(`# Rédiger une note

## Quand l’utiliser
Pour les notes.

## Étapes
1. Lire [references/rules.md](references/rules.md).

## Résultats
Une note Word.

## Garde-fous et revue humaine
Le responsable décide.

## Journal d’exécution
Crédits.
`, 'Rédige des notes. À utiliser quand l’utilisateur demande « rédige une note ».');
    const ja = skill(`# 報告書の作成

## 使用するタイミング
報告書を作るとき。

## 手順
1. [references/rules.md](references/rules.md) を読みます。

## 出力
Word 文書。

## ガードレールと人によるレビュー
担当者が判断します。

## 実行記録
クレジット。
`, '報告書を作成します。「報告書を作って」と言われたときに使用します。');
    for (const body of [fr, fr.replace('## Étapes', '## Déroulé'), ja]) {
      const report = await checkSkill(new Map([['SKILL.md', body], ['references/rules.md', '# Rules'], ['dev/eval-cases.md', '# Cases']]));
      expect(report.errors).toEqual([]);
      expect(report.warnings).toEqual([]);
    }
  });

  it('accepts headings and "when to use" wording in German and Italian', async () => {
    const german = skill(`# Entscheidungsnotiz erstellen

## Wann verwenden und wann nicht
Für Entscheidungsnotizen.

## Ablauf
1. [references/rules.md](references/rules.md) lesen.

## Ergebnisse
Eine Word-Notiz.

## Menschliche Prüfung und Leitplanken
Die Planerin entscheidet.

## Ausführungsprotokoll
Credits.
`, 'Erstellt Entscheidungsnotizen. Verwenden Sie diesen Skill, wenn jemand „eine Notiz erstellen“ möchte.');
    const italian = skill(`# Redigere una nota

## Quando usarla e quando no
Per le note decisionali.

## Procedura
1. Leggere [references/rules.md](references/rules.md).

## Risultati
Una nota Word.

## Revisione umana e salvaguardie
Decide il responsabile.

## Registro dell’esecuzione
Crediti.
`, 'Redige note decisionali. Da usare quando l’utente chiede «redigi una nota».');
    for (const body of [german, german.replace('## Ablauf', '## Arbeitsschritte').replace('## Ausführungsprotokoll', '## Protokoll der Ausführung'), italian, italian.replace('## Procedura', '## Flusso di lavoro').replace('## Registro dell’esecuzione', '## Registro di esecuzione')]) {
      const report = await checkSkill(new Map([['SKILL.md', body], ['references/rules.md', '# Rules'], ['dev/eval-cases.md', '# Cases']]));
      expect(report.errors, body.slice(0, 80)).toEqual([]);
      expect(report.warnings, body.slice(0, 80)).toEqual([]);
    }
  });

  it('recognises natural "use when" wording without quotes in Spanish, French, German and Italian', async () => {
    for (const description of [
      'Prepara notas. Úsala cuando el usuario pida una nota de decisión.',
      'Prepara notas. Utilízala cuando el usuario pida una nota de decisión.',
      'Rédige des notes. À utiliser lorsqu’un planificateur demande une note de décision.',
      'Erstellt Notizen. Verwenden Sie diesen Skill, wenn ein Planer eine Entscheidungsnotiz anfordert.',
      'Erstellt Notizen. Wenn ein Planer eine Entscheidungsnotiz anfordert, diesen Skill einsetzen.',
      'Redige note. Usala quando un pianificatore chiede una nota decisionale.',
      'Redige note. Quando un pianificatore chiede una nota decisionale, utilizza questa skill.',
    ]) {
      const report = await checkSkill(new Map([['SKILL.md', good.replace(/description: .*$/m, `description: ${JSON.stringify(description)}`)], ['references/rules.md', '# Rules'], ['dev/eval-cases.md', '# Cases']]));
      expect(report.issues!.map((i) => i.key), description).not.toContain('check.descriptionWhen');
    }
  });
});

describe('the Cowork experience frame', () => {
  const frameText = `
## Workflow
### Step 0: Set up
Find /mnt/user-config/skills/draft-brief and copy [scripts/cwkit.py](scripts/cwkit.py) and [scripts/sample_files.py](scripts/sample_files.py).
### Step 1: Welcome
Show [references/welcome-card.json](references/welcome-card.json) with render_ui, then ask with AskUserQuestion.
### Step 2: Gather
Write [assets/sample-files.json](assets/sample-files.json) as files.
### Step 6: Hand back
Fill [examples/pack-model.json](examples/pack-model.json), run cwkit.py build, publish with CopyArtifact and show result-card.json with render_ui.
`;
  const framed = () => new Map([
    ['SKILL.md', good.replace('metadata:\n', 'metadata:\n  category: analysis\n  icon: DataPie\n') + frameText],
    ['references/rules.md', '# Rules'], ['dev/eval-cases.md', '# Cases'],
    ['references/welcome-card.json', JSON.stringify(welcomeCard({ title: 'Draft my brief', steps: [{ name: 'Reads' }, { name: 'Checks' }, { name: 'Drafts' }, { name: 'Lists' }], outputs: [{ kind: 'word', name: 'Brief' }] }))],
    ['assets/sample-files.json', guide('kit/example-sample-files.json')],
    ['examples/pack-model.json', guide('kit/example-pack-model.json')],
    ...kitFiles(),
  ]);

  it('holds a skill being forged to the frame, and asks only advice of an older one', async () => {
    const plain = new Map([['SKILL.md', good], ['references/rules.md', '# Rules'], ['dev/eval-cases.md', '# Cases']]);
    const required = await checkSkill(plain, { frame: 'require' });
    expect(required.issues!.filter((i) => i.level === 'error').map((i) => i.key)).toEqual([
      'check.frameWelcome', 'check.frameRender', 'check.frameQuestion', 'check.framePublish', 'check.frameResult', 'check.frameKit',
      'check.frameSetup', 'check.frameSamples', 'check.framePackModel',
    ]);
    expect(mustFix(required)).toHaveLength(9);
    const advised = await checkSkill(plain, { frame: 'advise' });
    expect(advised.errors).toEqual([]);
    expect(advised.issues!.filter((i) => i.key.startsWith('check.frame'))).toHaveLength(10);
    expect(mustFix(advised)).toEqual([]);
    expect((await checkSkill(plain)).issues!.some((i) => i.key.startsWith('check.frame'))).toBe(false);
  });

  it('passes a framed package, the Studio\'s kit and the output kit\'s check of the pack model included', async () => {
    const report = await checkSkill(framed(), { frame: 'require' });
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
  });

  it('passes a framed package whose run ends in an email and an answer, with no workbook and no document', async () => {
    const files = framed();
    files.set('assets/sample-files.json', guide('kit/example-sample-files-message.json'));
    files.set('examples/pack-model.json', guide('kit/example-pack-model-message.json'));
    const report = await checkSkill(files, { frame: 'require' });
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
  });

  it('refuses outputs the output kit does not allow, and a run that chooses its outputs without saying how it was done', async () => {
    const files = framed();
    const model = JSON.parse(guide('kit/example-pack-model-message.json'));
    model.outputs.make = ['document', 'deck'];
    delete model.page.how;
    files.set('examples/pack-model.json', JSON.stringify(model));
    const text = (await checkSkill(files, { frame: 'require' })).errors.join('\n');
    if (pythonAvailable) expect(text).toMatch(/outputs\.make has both document and deck.*page\.how is missing/);
  });

  it('refuses a welcome card Copilot would not draw, thin or personal sample files, and a pack model the kit refuses', async () => {
    const files = framed();
    files.set('references/welcome-card.json', JSON.stringify({ type: 'AdaptiveCard', version: '1.6', body: [{ type: 'TextBlock', text: 'Hi', wrap: true }] }));
    files.set('assets/sample-files.json', JSON.stringify({ documents: [{ file: 'a.xlsx', kind: 'xlsx', sheets: [] }, { file: 'b.eml', kind: 'eml', blocks: [{ kind: 'paragraph', text: 'Mail jo@contoso.com' }] }] }));
    const model = JSON.parse(guide('kit/example-pack-model.json'));
    delete model.meta.period;
    files.set('examples/pack-model.json', JSON.stringify(model));
    const text = (await checkSkill(files, { frame: 'require' })).errors.join('\n');
    expect(text).toMatch(/welcome-card\.json is missing or not right \(the last TextBlock has no "id": "start"/);
    expect(text).toMatch(/sample-files\.json.*it holds an email address/);
    if (pythonAvailable) expect(text).toMatch(/pack-model\.json does not pass the output kit’s check: meta\.period is missing/);
  });

  it('reads sample files the way the sample writer does', () => {
    expect(sampleProblems(guide('kit/example-sample-files.json'))).toEqual([]);
    expect(sampleProblems(JSON.stringify({ documents: [{ file: 'a.xlsx', kind: 'xlsx', sheets: [{ columns: ['A'], rows: [['x', 'y']] }] }, { file: 'notes.md', kind: 'docx', blocks: [] }] })))
      .toEqual(['a.xlsx: every row is a list no longer than the columns', 'notes.md: kind must be xlsx, csv, docx, md or eml and match the file name', 'notes.md: needs blocks (heading, paragraph, bullets or table)']);
  });
});

describe('describedAs', () => {
  it('reads what a skill does from its description, without the trigger phrases', () => {
    const md = (description: string) => `---\nname: prepare-recovery-decision\ndescription: >-\n  ${description}\n---\n\n# Body\n`;
    expect(describedAs(md('Prepares a costed recovery decision for one order outside routine rules. Use when asked to "Prepare a recovery decision".')))
      .toBe('Prepares a costed recovery decision for one order outside routine rules.');
    expect(describedAs(md('Redige note decisionali per il forum. Usala quando un pianificatore chiede una nota.')))
      .toBe('Redige note decisionali per il forum. Usala quando un pianificatore chiede una nota.');
    // "Do not use for" is not where the triggers start: the summary never ends mid-sentence.
    expect(describedAs(md('Drafts decision notes for the forum. Do not use for board papers. Use this skill when a planner asks for a note.')))
      .toBe('Drafts decision notes for the forum. Do not use for board papers.');
    expect(describedAs('# No front matter')).toBeUndefined();
  });
});