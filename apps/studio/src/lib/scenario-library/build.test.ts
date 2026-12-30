/** Tests for lib/scenario-library/build: the kit's own scripts build a skill's sample files and example output, and the zips. */
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { repoPath } from '../env';
import { pythonCommand } from '../forge/check';
import { buildWithKit, KitBuildError, skillZipFiles, zipFiles } from './build';

const kit = (name: string) => readFileSync(repoPath('config', 'authoring', 'kit', name), 'utf8');
// The build needs Python 3 with openpyxl, python-docx and python-pptx (the Dockerfile installs them); without them it is skipped.
const py = await pythonCommand();
const ready = py ? await promisify(execFile)(py, ['-c', 'import openpyxl, docx, pptx'], { timeout: 30_000 }).then(() => true, () => false) : false;

describe('the library\'s zips', () => {
  it('are sorted whatever the case, dated as the library dates them, with no folder entries', async () => {
    const zip = await JSZip.loadAsync(await zipFiles([
      { name: 'scripts/b.py', bytes: Buffer.from('b') }, { name: 'SKILL.md', bytes: Buffer.from('s') }, { name: 'references/a.md', bytes: Buffer.from('a') },
    ]));
    const entries = Object.values(zip.files);
    expect(entries.map((e) => e.name)).toEqual(['references/a.md', 'scripts/b.py', 'SKILL.md']);
    expect(entries.every((e) => !e.dir && e.date.toISOString() === '2026-01-01T09:00:00.000Z' && e.unixPermissions === 0o100644)).toBe(true);
  });

  it('ship a skill with SKILL.md at the top, the kit\'s scripts and its assets, and never its development files', async () => {
    const files = new Map([
      ['SKILL.md', '---\nname: x\n---\n'], ['references/rules.md', 'rules'], ['assets/sample-files.json', '{}'], ['examples/pack-model.json', '{}'],
      ['dev/eval-cases.md', 'cases'], ['assets/logo.png', `data:image/png;base64,${Buffer.from('PNG').toString('base64')}`],
    ]);
    const names = skillZipFiles(files).map((f) => f.name).sort();
    expect(names).toEqual(['SKILL.md', 'assets/logo.png', 'assets/sample-files.json', 'examples/pack-model.json', 'references/rules.md', 'scripts/cwkit.py', 'scripts/sample_files.py']);
    expect(skillZipFiles(files).find((f) => f.name === 'assets/logo.png')!.bytes.toString()).toBe('PNG');
    expect(skillZipFiles(files).find((f) => f.name === 'scripts/cwkit.py')!.bytes.toString('utf8')).toBe(kit('cwkit.py'));
  });
});

describe.skipIf(!ready)('building with the kit', () => {
  it('writes the sample files and builds the example output and result card from the package\'s JSON', async () => {
    const built = await buildWithKit(kit('example-sample-files.json'), kit('example-pack-model.json'));
    const samples = JSON.parse(kit('example-sample-files.json')) as { documents: { file: string }[] };
    expect(built.samples.map((f) => f.name).sort()).toEqual([...samples.documents.map((d) => d.file), 'About these sample files.docx'].sort());
    expect(built.outputs.map((f) => f.name.split(' - ').pop()).sort()).toEqual(['October 2026.xlsx', 'commentary.docx', 'what Cowork did.html']);
    expect(built.page?.name).toMatch(/what Cowork did\.html$/);
    expect(built.card).toMatchObject({ type: 'AdaptiveCard', version: '1.6' });
  }, 120_000);

  it('gives the kit\'s own words when the PACK MODEL is wrong, for the author to fix', async () => {
    const broken = JSON.stringify({ ...JSON.parse(kit('example-pack-model.json')), kpis: 'none' });
    await expect(buildWithKit(kit('example-sample-files.json'), broken)).rejects.toThrow(KitBuildError);
  }, 120_000);

  it('builds a run that ends in a message as an email draft Outlook opens unsent and a page that says how it was done, with no workbook', async () => {
    const built = await buildWithKit(kit('example-sample-files-message.json'), kit('example-pack-model-message.json'));
    expect(built.outputs.map((f) => f.name).sort()).toEqual(['Contoso Manufacturing - Reply to Fabrikam about INV-20417 - what Cowork did.html', 'Reply to Fabrikam Packaging about INV-20417.eml']);
    const eml = built.outputs.find((f) => f.name.endsWith('.eml'))!.bytes.toString('latin1');
    expect(eml).toMatch(/^X-Unsent: 1\r$/m);
    expect(eml).toMatch(/^To: Fabrikam Packaging accounts receivable\r$/m);
    expect(eml).toMatch(/^Subject: RE: Overdue invoice INV-20417\r$/m);
    expect(eml).not.toMatch(/^(From|Date):/m);
    const body = Buffer.from(eml.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8');
    expect(body).toContain('Please send us the signed delivery note');
    expect(body).not.toMatch(/\[S\d/);
    const page = built.page!.bytes.toString('utf8');
    expect(page).toContain('<h2>How it was done</h2>');
    expect(page).toContain('<dt>What it left to you</dt>');
    expect(page).toContain('Check before you use it');
    expect(page).toContain('<h2>The email, ready to check</h2>');
    expect(page).toContain('Run record');
    expect(page).not.toMatch(/workbook/i);
    const card = JSON.stringify(built.card);
    expect(card).toContain('Your reply to Fabrikam Packaging about invoice INV-20417 is ready to check and send');
    expect(card).toContain('Check first: Ask the packaging buyer whether the other 50 rolls arrived before you send the reply.');
    expect(card).toContain('"text":"Email"');
    expect(card).not.toMatch(/"text":"(Excel|Word)"|workbook/);
  }, 120_000);

  it('builds an email draft and the page for a message alone, and only the page for an answer and a Teams message', async () => {
    const model = JSON.parse(kit('example-pack-model-message.json'));
    const email = await buildWithKit(kit('example-sample-files-message.json'), JSON.stringify({ ...model, outputs: { make: ['message'], message: model.outputs.message } }));
    expect(email.outputs.map((f) => f.name.split('.').pop()).sort()).toEqual(['eml', 'html']);
    expect(email.page!.bytes.toString('utf8')).toContain('<h2>How it was done</h2>');
    const teams = { ...model.outputs.message, channel: 'teams' };
    const chat = await buildWithKit(kit('example-sample-files-message.json'), JSON.stringify({ ...model, outputs: { make: ['answer', 'message'], answer: model.outputs.answer, message: teams } }));
    expect(chat.outputs.map((f) => f.name)).toEqual(['Contoso Manufacturing - Reply to Fabrikam about INV-20417 - what Cowork did.html']);
    const card = JSON.stringify(chat.card);
    expect(card).toContain('"text":"Why invoice INV-20417 is not paid"');
    expect(card).toContain('INV-20417 is blocked because our goods receipt shows 100 of the 150 rolls of void fill paper it bills. The block holds');
    // A Teams message has no file to open, so the card shows it whole.
    expect(card).toContain('please send a credit note for 50 rolls');
    expect(chat.page!.bytes.toString('utf8')).toContain('<h2>The answer</h2>');
  }, 120_000);

  it('builds a model without outputs.make as before: the workbook, the Word document and the page, with what Cowork did', async () => {
    const model = JSON.parse(kit('example-pack-model.json'));
    const old = { ...model, page: { ...model.page, how: undefined, check: undefined }, outputs: { document_kind: 'word', document_suffix: 'commentary' } };
    const built = await buildWithKit(kit('example-sample-files.json'), JSON.stringify(old));
    expect(built.outputs.map((f) => f.name.split(' - ').pop()).sort()).toEqual(['October 2026.xlsx', 'commentary.docx', 'what Cowork did.html']);
    const page = built.page!.bytes.toString('utf8');
    expect(page).toContain('<h2>What Cowork did</h2>');
    expect(page).toContain('Four steps by Cowork, each with what it did and what came of it.');
    expect(page).not.toContain('How it was done');
    expect(JSON.stringify(built.card)).toMatch(/"text":"Excel".*"text":"Word".*"text":"Web page"/);
  }, 120_000);

  it('refuses outputs the kit does not know, or a document and a deck together, and a run without page.how', async () => {
    const model = JSON.parse(kit('example-pack-model-message.json'));
    const bad = JSON.stringify({ ...model, page: { ...model.page, how: [] }, outputs: { ...model.outputs, make: ['document', 'deck', 'spreadsheet'] } });
    const error = await buildWithKit(kit('example-sample-files-message.json'), bad).then(() => undefined, (e: Error) => e);
    expect(error).toBeInstanceOf(KitBuildError);
    expect(error!.message).toMatch(/outputs\.make has 'spreadsheet', which is not answer, message, document, deck or workbook/);
    expect(error!.message).toMatch(/outputs\.make has both document and deck/);
    expect(error!.message).toMatch(/page\.how is missing/);
  }, 120_000);
});
