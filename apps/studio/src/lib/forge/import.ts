import type { Readable } from 'node:stream';
import JSZip from 'jszip';
import { getWorkshop, keys, newId, now, updateWorkshop } from '../data';
import { addEvidence, cleanFileName } from '../evidence';
import type { User } from '../identity/session';
import { forgedBySuggestion } from '../links';
import type { EvidenceMoment, SkillFile, SkillRef } from '../model';
import { store } from '../store';
import { fitText } from '../text-fit';
import { ASSET_TYPES, encodeAsset } from './assets';
import { AUTOPILOT_PROFILE, COMPANION_LIMIT, describedAs, frontMatter } from './check';
import { readVersion, saveVersion } from './index';

/**
 * Skills, or a whole plugin, built with the customer in Cowork and brought back to the workshop (import_skills, the Skills tab's
 * Import from Cowork). Each skill becomes its skill's current version: a new version of the workshop's skill with the same name, else
 * a new skill (linked to the suggestion of that name). Marked `imported`, so that updating the demo keeps it as the team built it.
 */
export type ImportedSkill = {
  skill_id: string; name: string; title: string; version: number; created: boolean; unchanged?: true; suggestion_id?: string;
  files: number; check: { errors: number; warnings: number };
};
/** A file or skill the import left out, and why, for the person to see. */
export type Skipped = { path: string; reason: string };
/** What an import did: each skill and the version it became, what it left out and why, and the evidence that records it. */
export type ImportResult = { imported: ImportedSkill[]; skipped: Skipped[]; evidence_id: string };

/** A file the import refuses as a whole: the person can change it and try again. */
export class SkillImportError extends Error {}

const MB = 1024 * 1024;
const MAX_ENTRIES = 500;
const MAX_BYTES = 50 * MB;
const MAX_SKILLS = 20;
const MAX_FILE = 5 * MB;
const NO_SKILLS = 'No skills found: a skill is a folder with a SKILL.md.';
/** Kept as text (Windows line ends made plain); other files a skill may carry are kept as they are (assets.ts). */
const TEXT = /\.(md|markdown|txt|py|mjs|json|ya?ml|csv|tsv|html?|xml|svg|sh|ps1|toml|ini|cfg)$/i;
const CONNECTORS = 'connectors are not imported; the Studio\'s plugin adds its own';
/** Parts of a plugin that are not skills, said once each; the rest (the manifest, icons, read-mes) passes in silence. */
const PARTS: [RegExp, string][] = [
  [/^(?:.*\/)?commands\//, 'commands are not imported, only skills'],
  [/^(?:.*\/)?agents\//, 'agents are not imported, only skills'],
  [/^(?:.*\/)?hooks\//, 'hooks are not imported, only skills'],
];

type Found = { name: string; files: Map<string, string>; whole: boolean };
/** What an import does with one skill: its files as they will be kept, and the skill they go to (none: a new one). */
type Plan = { name: string; title: string; skillMd: string; files: Map<string, string>; existing?: SkillRef; suggestionId?: string; unchanged: boolean };

const asText = (bytes: Buffer) => bytes.toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const nameOf = (skillMd: string) => { const n = frontMatter(skillMd).data?.name; return typeof n === 'string' && n.trim() ? n.trim() : undefined; };
const titleOf = (skillMd: string) => skillMd.match(/^#\s+(.+)$/m)?.[1]?.trim();

/** An entry's bytes, counted as they are inflated: undefined past `max`; the whole import stops once the archive has given `budget.left`. */
function readEntry(entry: JSZip.JSZipObject, max: number, budget: { left: number }): Promise<Buffer | undefined> {
  const declared = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
  if (declared > max) return Promise.resolve(undefined);
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const stream = entry.nodeStream('nodebuffer') as unknown as Readable;
    const stop = () => { stream.removeAllListeners('data'); stream.destroy(); };
    stream.on('data', (chunk: Buffer) => {
      size += chunk.length;
      budget.left -= chunk.length;
      if (budget.left < 0) { stop(); reject(new SkillImportError('The archive expands beyond the size limit.')); return; }
      if (size > max) { stop(); resolve(undefined); return; }
      chunks.push(chunk);
    });
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', () => reject(new SkillImportError('The file is not a valid ZIP archive.')));
  });
}

/** The skills in a ZIP: every folder with a SKILL.md (the outermost, when one holds another), with the files a skill may carry. */
async function fromZip(bytes: Buffer, skipped: Skipped[]): Promise<Found[]> {
  const zip = await JSZip.loadAsync(bytes).catch(() => { throw new SkillImportError('The file is not a valid ZIP archive.'); });
  const entries = Object.values(zip.files).filter((e) => !e.dir);
  if (entries.length > MAX_ENTRIES) throw new SkillImportError('The archive has too many parts.');
  const said = new Set<string>();
  const skip = (path: string, reason: string) => { if (!said.has(path)) { said.add(path); skipped.push({ path, reason }); } };
  const budget = { left: MAX_BYTES };
  const files: { path: string; entry: JSZip.JSZipObject }[] = [];
  for (const entry of entries) {
    const path = entry.name.replace(/\\/g, '/').replace(/^(?:\.?\/)+/, '');
    const parts = path.split('/');
    if (parts.some((p) => p === '__MACOSX' || p === 'node_modules')) continue;
    if (parts.at(-1) === '.mcp.json') { skip(path, CONNECTORS); continue; }
    if (parts.some((p) => p.startsWith('.'))) continue;
    files.push({ path, entry });
  }
  const roots: string[] = [];
  const marked = files.filter((f) => f.path === 'SKILL.md' || f.path.endsWith('/SKILL.md')).map((f) => f.path.slice(0, -'SKILL.md'.length));
  for (const root of marked.sort((a, b) => a.split('/').length - b.split('/').length)) if (!roots.some((r) => root.startsWith(r))) roots.push(root);
  if (!roots.length) throw new SkillImportError(NO_SKILLS);
  if (roots.length > MAX_SKILLS) throw new SkillImportError(`The file holds ${roots.length} skills; import at most ${MAX_SKILLS} at a time.`);

  for (const { path, entry } of files.filter((f) => !roots.some((r) => f.path.startsWith(r)))) {
    const part = PARTS.map(([re, reason]) => [re.exec(path)?.[0], reason] as const).find(([at]) => at);
    if (part) skip(part[0]!, part[1]);
    else if (path.split('/').pop() === 'manifest.json') {
      const manifest = await readEntry(entry, MB, budget);
      const connectors = (() => { try { return (JSON.parse(manifest?.toString('utf8') ?? '{}') as { agentConnectors?: unknown[] }).agentConnectors; } catch { return undefined; } })();
      if (Array.isArray(connectors) && connectors.length) skip(path, `its ${CONNECTORS}`);
    }
  }

  const found: Found[] = [];
  for (const root of roots) {
    const label = root || 'SKILL.md';
    const skill = new Map<string, string>();
    for (const { path, entry } of files.filter((f) => f.path.startsWith(root))) {
      const rel = path.slice(root.length);
      // The same rule as a file edited in the Studio (editSkillFile).
      if (!/^[A-Za-z0-9 ._\-/!()]+$/.test(rel) || rel.split('/').some((p) => !p || p === '..' || p.startsWith('.'))) { skip(path, 'the file name has characters a skill cannot use'); continue; }
      if (/\.(css|js)$/i.test(rel)) { skip(path, 'Cowork packages may not contain .css or .js files'); continue; }
      const text = rel === 'SKILL.md' || TEXT.test(rel);
      if (!text && !ASSET_TYPES.test(rel)) { skip(path, 'a skill cannot carry this kind of file'); continue; }
      const body = await readEntry(entry, MAX_FILE, budget);
      if (!body) { skip(path, 'larger than the 5 MB limit for a skill file'); continue; }
      skill.set(rel, text ? asText(body) : encodeAsset(rel, body));
    }
    const skillMd = skill.get('SKILL.md');
    const name = skillMd === undefined ? undefined : nameOf(skillMd);
    const companions = [...skill.keys()].filter((p) => p !== 'SKILL.md' && !p.startsWith('dev/')).length;
    if (skillMd === undefined) skip(label, 'its SKILL.md could not be read');
    else if (!name) skip(label, 'its SKILL.md has no name in its front matter');
    else if (name.length > 64) skip(label, 'its name is longer than 64 characters');
    else if (companions > COMPANION_LIMIT) skip(label, `it has ${companions} companion files; Cowork allows ${COMPANION_LIMIT}`);
    else if (found.some((f) => f.name === name)) skip(label, `another skill in the file is also named ${name}`);
    else found.push({ name, files: skill, whole: true });
  }
  return found;
}

/** A SKILL.md on its own: it changes the skill's instructions, and the skill's other files stay. */
function fromMarkdown(fileName: string, bytes: Buffer): Found[] {
  if (bytes.length > MAX_FILE) throw new SkillImportError(`${fileName} is larger than the 5 MB limit for a skill file.`);
  const skillMd = asText(bytes);
  const name = nameOf(skillMd);
  if (!name) throw new SkillImportError(NO_SKILLS);
  if (name.length > 64) throw new SkillImportError(`No skill could be imported: ${fileName}: its name is longer than 64 characters.`);
  return [{ name, files: new Map([['SKILL.md', skillMd]]), whole: false }];
}

/** The evidence that records what the team built: each skill's name, title and SKILL.md, for the analysis to read. */
function evidenceDocument(fileName: string, skills: { name: string; title: string; skillMd: string }[]): string {
  const fence = (text: string) => '`'.repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1)));
  return [
    '# Skills built with the customer in Cowork', '',
    `Imported from ${fileName}. Each is the skill's current version in the Studio, as the team built it with the customer.`, '',
    ...skills.flatMap((s) => [`## ${s.title} (${s.name})`, '', `${fence(s.skillMd)}markdown`, s.skillMd.trimEnd(), fence(s.skillMd), '']),
  ].join('\n');
}

/**
 * Brings a .zip or a SKILL.md of skills built in Cowork into the workshop: each becomes the current version of its skill (the one with
 * its name, or a new one), and one evidence document records them. A ZIP is read within limits (500 parts, 50 MB once inflated,
 * 20 skills, 5 MB a file); connectors, commands, agents, hooks and files a skill cannot carry are skipped, with the reason.
 */
export async function importSkills(user: User, workshopId: string, file: { name: string; bytes: Buffer }, options: { moment?: EvidenceMoment } = {}): Promise<ImportResult> {
  const workshop = await getWorkshop(user, workshopId);
  const skipped: Skipped[] = [];
  const found = /\.zip$/i.test(file.name) ? await fromZip(file.bytes, skipped)
    : /\.md$/i.test(file.name) ? fromMarkdown(file.name, file.bytes)
      : undefined;
  if (!found) throw new SkillImportError('Choose a .zip or a SKILL.md file.');
  if (!found.length) throw new SkillImportError(`No skill could be imported: ${skipped.slice(0, 3).map((s) => `${s.path}: ${s.reason}`).join('; ')}.`);

  // Each skill is matched against the workshop as it was: the skill with its name, else a suggestion of that name with no skill yet.
  const forged = forgedBySuggestion(workshop.suggestions, workshop.skills);
  const plans: Plan[] = [];
  for (const f of found) {
    const existing = workshop.skills.filter((k) => k.name === f.name).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    const suggestion = existing ? undefined : workshop.suggestions.find((s) => s.name === f.name && !forged.has(s.id) && !plans.some((p) => p.suggestionId === s.id));
    const current: SkillFile[] = existing ? (await readVersion(user, workshopId, existing.id, existing.version).catch(() => undefined))?.files ?? [] : [];
    const files = new Map(f.files);
    // A SKILL.md alone keeps the skill's other files. A folder is the whole skill, but for the Studio's evaluation cases (dev/), which
    // a Cowork package does not carry.
    const ownDev = [...f.files.keys()].some((p) => p.startsWith('dev/'));
    for (const c of current) if (!files.has(c.path) && (!f.whole || (!ownDev && c.path.startsWith('dev/')))) files.set(c.path, c.body);
    const unchanged = Boolean(existing) && current.length === files.size && current.every((c) => files.get(c.path) === c.body);
    const skillMd = files.get('SKILL.md') ?? '';
    plans.push({ name: f.name, title: titleOf(skillMd) ?? existing?.title ?? f.name, skillMd, files, existing, suggestionId: suggestion?.id, unchanged });
  }

  // One evidence document per import, recorded first so that a workshop at its evidence limit changes nothing; the same document is
  // not added twice.
  const stem = file.name.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, '');
  const docName = `${/^skill$/i.test(stem) && plans.length === 1 ? plans[0].name : stem} - skills built in Cowork.md`;
  const doc = Buffer.from(evidenceDocument(file.name, plans), 'utf8');
  const same = workshop.evidence.find((e) => e.name === cleanFileName(docName) && e.size === doc.length && e.moment === options.moment);
  const again = same && (await store().getBytes(keys.evidence(user, workshopId, same.id, 'original')).catch(() => null))?.equals(doc);
  const record = () => addEvidence(user, workshopId, docName, doc, `Skills built with the customer in Cowork, imported: ${plans.map((p) => p.name).join(', ')}`,
    { kind: 'document', classification: 'general', ...(options.moment ? { moment: options.moment } : {}) })
    // A workshop at its evidence limit refuses the import as a whole, as it refuses any upload.
    .catch((error: Error) => { throw /evidence limit/.test(error.message) ? new SkillImportError(error.message) : error; });
  const evidenceId = again ? same.id : (await record()).id;

  const at = now();
  const check = (k: SkillRef) => ({ errors: k.check?.errors ?? 0, warnings: k.check?.warnings ?? 0 });
  const imported: ImportedSkill[] = [];
  for (const p of plans) {
    if (p.unchanged && p.existing) {
      // No new version, but it is what the team built with the customer: updating the demo keeps it.
      const k = p.existing;
      await updateWorkshop(user, workshopId, (w) => { const s = w.skills.find((x) => x.id === k.id); if (s) s.imported = at; });
      imported.push({ skill_id: k.id, name: k.name, title: k.title, version: k.version, created: false, unchanged: true, ...(k.suggestionId ? { suggestion_id: k.suggestionId } : {}), files: p.files.size, check: check(k) });
      continue;
    }
    const described = describedAs(p.skillMd);
    const summary = described ? { summary: fitText(described, 600) } : {};
    const ref: SkillRef = p.existing
      ? { ...p.existing, ...summary, imported: at }
      : { id: newId('k_'), name: p.name, title: p.title, target: p.files.has(AUTOPILOT_PROFILE) ? 'autopilot' : 'cowork', version: 0, updatedAt: at, ...(p.suggestionId ? { suggestionId: p.suggestionId } : {}), ...summary, imported: at };
    const saved = await saveVersion(user, workshopId, ref, p.files, `Imported from Cowork (${file.name})`);
    imported.push({ skill_id: saved.id, name: saved.name, title: saved.title, version: saved.version, created: !p.existing, ...(saved.suggestionId ? { suggestion_id: saved.suggestionId } : {}), files: p.files.size, check: check(saved) });
  }
  return { imported, skipped, evidence_id: evidenceId };
}
