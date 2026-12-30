import type JSZip from 'jszip';
import { keys, now } from '../data';
import { cleanFileName } from '../evidence';
import { readVersion } from '../forge';
import type { User } from '../identity/session';
import type { Workshop } from '../model';
import { readDemoServer } from '../mcp/servers';
import { store } from '../store';
import { PACK_FORMAT, PACK_VERSION } from './format';

/** Formats that are already compressed (Office, PDF, pictures) are stored as they are; text is compressed. */
const COMPRESSIBLE = /\.(md|markdown|txt|csv|tsv|json|xml|ya?ml|log|vtt|srt|eml|svg|html?)$/i;
/** Where an evidence file goes in a pack: its place in the list and its cleaned name, as "evidence/02-volumes.csv". */
export const evidencePath = (index: number, name: string) => `evidence/${String(index + 1).padStart(2, '0')}-${cleanFileName(name)}`;

/**
 * Everything someone else needs to carry on with the workshop: the evidence as uploaded, and a `studio/` folder with
 * the workshop, the current version of every skill, and every demo server's tools, data, branding and views. Demo
 * server tokens and URLs, GitHub connections and settings never go in: an import makes its own.
 * Returns where each evidence file was written, by evidence id.
 */
export async function addStudioSection(zip: JSZip, user: User, w: Workshop): Promise<Map<string, string>> {
  const written = new Map<string, string>();
  const evidence = [];
  for (const [i, e] of w.evidence.entries()) {
    const original = await store().getBytes(keys.evidence(user, w.id, e.id, 'original'));
    // A recording is kept as its transcript only: the pack carries the transcript, as a text file.
    const name = original ? e.name : `${e.name}.txt`;
    const bytes = original ?? await store().getBytes(keys.evidence(user, w.id, e.id, 'text.txt'));
    if (!bytes) continue;
    const file = evidencePath(i, name);
    zip.file(file, bytes, { compression: COMPRESSIBLE.test(name) ? 'DEFLATE' : 'STORE' });
    written.set(e.id, file);
    evidence.push({ name, note: e.note, file, purpose: e.purpose });
  }

  const skills = [];
  for (const [i, ref] of w.skills.entries()) {
    const version = await readVersion(user, w.id, ref.id, ref.version).catch(() => null);
    if (!version) continue;
    const file = `studio/skills/${i + 1}.json`;
    zip.file(file, JSON.stringify({ files: version.files, note: version.note, createdAt: version.createdAt, ...(version.model ? { model: version.model } : {}) }));
    skills.push({
      name: ref.name, title: ref.title, target: ref.target, version: ref.version, updatedAt: ref.updatedAt,
      contentVersion: ref.contentVersion,
      ...(ref.suggestionId ? { suggestionId: ref.suggestionId } : {}), ...(ref.model ? { model: ref.model } : {}),
      ...(ref.summary ? { summary: ref.summary } : {}), ...(ref.locale ? { locale: ref.locale } : {}), ...(ref.imported ? { imported: ref.imported } : {}), file,
    });
  }

  const servers = [];
  for (const [i, ref] of w.servers.entries()) {
    const entry = {
      id: ref.id, kind: ref.kind, name: ref.name, ...(ref.system ? { system: ref.system } : {}), toolNames: ref.toolNames,
      ...(ref.tools ? { tools: ref.tools } : {}), ...(ref.views ? { views: ref.views } : {}), ...(ref.needId ? { needId: ref.needId } : {}),
    };
    if (ref.kind === 'connected') { servers.push({ ...entry, url: ref.url, ...(ref.apps?.length ? { apps: ref.apps } : {}), ...(ref.auth ? { auth: ref.auth } : {}) }); continue; }
    const demo = ref.token ? await readDemoServer(ref.token) : null;
    if (!demo) continue;
    const file = `studio/servers/${i + 1}.json`;
    zip.file(file, JSON.stringify({
      name: demo.name, system: demo.system, description: demo.description, tools: demo.tools, seed: demo.seed, data: demo.data,
      ...(demo.brand ? { brand: demo.brand } : {}), ...(demo.views?.length ? { views: demo.views } : {}), ...(demo.locale ? { locale: demo.locale } : {}),
    }));
    servers.push({ ...entry, file });
  }

  zip.file('studio/workshop.json', JSON.stringify({
    name: w.name, context: w.context, notes: w.notes, evidence,
    analysedAt: w.analysedAt, analysisModel: w.analysisModel, locale: w.locale,
    summary: w.summary, questions: w.questions, asIs: w.asIs, toBe: w.toBe, diagnosis: w.diagnosis, case: w.case, caseHistory: w.caseHistory,
    // A described skill names the files attached to it by where they are in the pack (evidence ids are made again on import).
    suggestions: w.suggestions.map((s) => {
      if (!s.files) return s;
      const files = s.files.map((id) => written.get(id)).filter((f): f is string => Boolean(f));
      const { files: _ids, ...rest } = s;
      return files.length ? { ...rest, files } : rest;
    }),
    qualification: w.qualification, toolNeeds: w.toolNeeds, servers, skills,
    ...(w.plugin?.name ? { plugin: { name: w.plugin.name } } : {}), deck: w.deck,
  }));
  zip.file('studio/manifest.json', JSON.stringify({ format: PACK_FORMAT, version: PACK_VERSION, exportedAt: now() }, null, 2));
  return written;
}
