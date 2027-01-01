import JSZip from 'jszip';
import type { z } from 'zod';
import { createCustomer, createProcess, createWorkshop, keys, newId, now, readTree, remove, updateWorkshop } from '../data';
import { deckBasis } from '../deck/basis';
import { publicOrigin } from '../env';
import { addEvidence, MAX_WORKSHOP_BYTES } from '../evidence';
import { pluginId } from '../export/plugin';
import { LIMITS } from '../extract';
import { checkSkill } from '../forge/check';
import { BadRequest } from '../http';
import type { Locale } from '../i18n/locales';
import type { User } from '../identity/session';
import type { AppView, Brand } from '../mcp/apps';
import { DEMO_DAYS, demoUrl, newToken, revokeDemoServer, saveDemoServer, toolSummary, viewSummaries } from '../mcp/servers';
import type { Dataset, DemoTool } from '../mcp/types';
import { appProblems } from '../mcp/view-check';
import type { DeckStory, ServerRef, SkillRef, Workshop } from '../model';
import { putJson } from '../store';
import { Manifest, PACK_FORMAT, PACK_LIMITS, PACK_VERSION, ServerFileData, SkillFileData, WorkshopFile, type PackLimits } from './format';

/** The refusal for a file that is not a workshop pack: not a zip, or without the Studio's manifest and format. */
export const NOT_PACK = 'This file is not a workshop pack from the studio.';
/** The refusal for a pack with too many entries, a file missing, too large or unreadable, or content that fails validation (logged). */
export const DAMAGED = 'This pack is damaged or incomplete.';
/** The refusal for a pack whose format version is later than this Studio reads. */
export const NEWER = 'This pack was made by a newer version of the studio.';
/** The refusal for a pack over the 200 MB import limit. */
export const TOO_LARGE = 'The pack is larger than the 200 MB import limit.';
const EVIDENCE_LIMIT = 'This workshop has reached its 150 MB evidence limit.';

/** A pack read and validated, ready to import: nothing here has touched storage yet. */
export type Pack = {
  workshop: WorkshopFile;
  evidence: Map<string, Buffer>;
  skills: Map<string, SkillFileData>;
  servers: Map<string, ServerFileData>;
};

const declaredSize = (entry: JSZip.JSZipObject) => (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
type Streamable = { internalStream(type: 'nodebuffer'): JSZip.JSZipStreamHelper<Buffer> };

/** The number of entries the zip's end record declares, read before anything is parsed; null when there is none. */
export function zipEntryCount(bytes: Buffer): number | null {
  for (let i = bytes.length - 22, end = Math.max(0, bytes.length - 22 - 65_535); i >= end; i--) {
    if (bytes.readUInt32LE(i) === 0x06054b50) return bytes.readUInt16LE(i + 10);
  }
  return null;
}

/**
 * Reads a pack. Only the entries the studio uses are decompressed, each checked against its own limit and a total
 * budget twice: by the size the zip declares, and by counting while it decompresses (a zip can lie about sizes).
 * Opening the zip decompresses nothing (no CRC pass over every entry), and the entry count is checked from the zip's
 * end record before any entry is parsed.
 */
export async function readPack(bytes: Buffer, limits: PackLimits = PACK_LIMITS): Promise<Pack> {
  if (bytes.length > limits.bytes) throw new BadRequest(TOO_LARGE);
  const count = zipEntryCount(bytes);
  if (count === null) throw new BadRequest(NOT_PACK);
  // 0xFFFF means a zip64 count: far more entries than a pack has.
  if (count > limits.entries || count === 0xffff) throw new BadRequest(DAMAGED);
  let zip: JSZip;
  try { zip = await JSZip.loadAsync(bytes, { checkCRC32: false }); } catch { throw new BadRequest(NOT_PACK); }
  if (Object.keys(zip.files).length > limits.entries) throw new BadRequest(DAMAGED);

  let budget = limits.read;
  const read = async (name: string, limit: number): Promise<Buffer> => {
    const entry = zip.file(name);
    if (!entry) throw new BadRequest(DAMAGED);
    const max = Math.min(limit, budget);
    if (declaredSize(entry) > max) throw new BadRequest(DAMAGED);
    const chunks: Buffer[] = [];
    let size = 0;
    await new Promise<void>((resolve, reject) => {
      const stream = (entry as unknown as Streamable).internalStream('nodebuffer');
      stream
        .on('data', (chunk) => {
          if (size > max) return;
          size += chunk.length;
          // Stop decompressing the moment it goes past what the entry may be.
          if (size > max) { stream.pause(); reject(new BadRequest(DAMAGED)); return; }
          chunks.push(chunk);
        })
        .on('error', () => reject(new BadRequest(DAMAGED)))
        .on('end', () => resolve())
        .resume();
    });
    budget -= size;
    return Buffer.concat(chunks, size);
  };
  const json = async (name: string, limit: number): Promise<unknown> => {
    const raw = await read(name, limit);
    try { return JSON.parse(raw.toString('utf8')); } catch { throw new BadRequest(DAMAGED); }
  };
  const valid = <S extends z.ZodType>(schema: S, value: unknown, what: string): z.output<S> => {
    const parsed = schema.safeParse(value);
    if (parsed.success) return parsed.data;
    console.error('[import]', what, parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    throw new BadRequest(DAMAGED);
  };

  if (!zip.file('studio/manifest.json')) throw new BadRequest(NOT_PACK);
  const manifest = await json('studio/manifest.json', limits.manifest);
  if ((manifest as { format?: unknown } | null)?.format !== PACK_FORMAT) throw new BadRequest(NOT_PACK);
  if (valid(Manifest, manifest, 'manifest').version > PACK_VERSION) throw new BadRequest(NEWER);

  const workshop = valid(WorkshopFile, await json('studio/workshop.json', limits.workshop), 'workshop');
  const evidence = new Map<string, Buffer>();
  let evidenceBytes = 0;
  for (const e of workshop.evidence) {
    if (evidence.has(e.file)) continue;
    const file = await read(e.file, LIMITS.fileBytes);
    evidenceBytes += file.length;
    if (evidenceBytes > MAX_WORKSHOP_BYTES) throw new BadRequest(EVIDENCE_LIMIT);
    evidence.set(e.file, file);
  }
  const skills = new Map<string, SkillFileData>();
  for (const s of workshop.skills) {
    if (!skills.has(s.file)) skills.set(s.file, valid(SkillFileData, await json(s.file, limits.skill), `skill ${s.name}`));
  }
  const servers = new Map<string, ServerFileData>();
  for (const s of workshop.servers) {
    if (s.kind === 'demo' && s.file && !servers.has(s.file)) servers.set(s.file, valid(ServerFileData, await json(s.file, limits.server), `server ${s.name}`));
  }
  return { workshop, evidence, skills, servers };
}

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Makes the workshop in the importer's own space, under the organisation and process of the same names (created when
 * missing, never inside the shipped sample, which is replaced when it updates). Returns the new workshop's id.
 */
export async function placeWorkshop(user: User, pack: Pack): Promise<string> {
  const { customer: customerName, process: processName } = pack.workshop.context;
  const tree = await readTree(user);
  const customer = tree.customers.find((c) => !c.sample && same(c.name, customerName)) ?? await createCustomer(user, customerName.trim() || 'Imported');
  const process = tree.processes.find((p) => p.customerId === customer.id && same(p.name, processName)) ?? await createProcess(user, customer.id, processName.trim() || 'Imported');
  const taken = new Set(tree.workshops.filter((w) => w.processId === process.id).map((w) => w.name.trim().toLowerCase()));
  const base = pack.workshop.name.trim() || 'Workshop';
  let name = base;
  for (let k = 2; taken.has(name.toLowerCase()); k++) name = `${base} (${k})`;
  return (await createWorkshop(user, process.id, name, { notes: pack.workshop.notes })).id;
}

/** Only https addresses without credentials are kept for connected servers (the studio itself never calls them). */
function httpsUrl(value?: string): string | undefined {
  try {
    const url = new URL(value ?? '');
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : undefined;
  } catch { return undefined; }
}

/**
 * Fills the new workshop: the evidence goes through the same reading as an upload, each demo server is recreated with a
 * new token (its tools, data, branding and views), each skill's current version is saved under a new id and checked,
 * and everything else is copied. Anything made is removed again if a step fails.
 */
export async function fillWorkshop(user: User, workshopId: string, pack: Pack, say: (note: string) => void = () => undefined): Promise<{ workshopId: string }> {
  const created: string[] = [];
  const src = pack.workshop;
  try {
    // Where each evidence file was in the pack, by its new id here: a described skill's attached files follow them.
    const evidenceIds = new Map<string, string>();
    for (const e of src.evidence) {
      say(`Reading ${e.name}`);
      evidenceIds.set(e.file, (await addEvidence(user, workshopId, e.name, pack.evidence.get(e.file)!, e.note, { purpose: e.purpose })).id);
    }
    const suggestions = src.suggestions.map((s) => {
      if (!s.files) return s;
      const files = s.files.map((f) => evidenceIds.get(f)).filter((id): id is string => Boolean(id));
      const { files: _paths, ...rest } = s;
      return files.length ? { ...rest, files } : rest;
    });

    const at = now();
    const expiresAt = new Date(Date.now() + DEMO_DAYS * 86_400_000).toISOString();
    const servers: ServerRef[] = [];
    for (const s of src.servers) {
      if (s.kind === 'connected') {
        const url = httpsUrl(s.url);
        const auth = s.auth && s.auth.type !== 'None' && s.auth.referenceId ? { type: s.auth.type, referenceId: s.auth.referenceId } : undefined;
        if (url) servers.push({ id: s.id, kind: 'connected', name: s.name, ...(s.system ? { system: s.system } : {}), url, toolNames: s.toolNames, ...(s.tools ? { tools: s.tools } : {}), ...(s.apps?.length ? { apps: s.apps } : {}), ...(s.needId ? { needId: s.needId } : {}), ...(auth ? { auth } : {}), createdAt: at });
        continue;
      }
      const file = s.file ? pack.servers.get(s.file) : undefined;
      if (!file) continue;
      const tools = file.tools as DemoTool[];
      // A view's app comes with its code: it is kept only while that code passes the static checks, otherwise its blocks are drawn.
      const views = (file.views as AppView[] | undefined)?.map((v) => (v.app && (typeof v.app.js !== 'string' || appProblems(v.app, tools).length)
        ? (({ app: _app, ...rest }) => ({ ...rest, fallback: 'The imported design did not pass the checks.' }))(v)
        : v));
      const token = newToken();
      await saveDemoServer({
        token, partition: user.partition, workshopId, name: file.name, system: file.system, description: file.description,
        createdAt: at, expiresAt, tools, seed: file.seed as Dataset, data: file.data as Dataset, calls: 0,
        ...(file.brand ? { brand: file.brand as Brand } : {}), ...(views?.length ? { views } : {}), ...(file.locale ? { locale: file.locale as Locale } : {}),
      });
      created.push(token);
      servers.push({
        id: s.id, kind: 'demo', name: s.name, system: file.system, url: demoUrl(token, publicOrigin()), token,
        toolNames: tools.map((t) => t.name), tools: tools.map(toolSummary), views: viewSummaries(views), ...(s.needId ? { needId: s.needId } : {}), createdAt: at, expiresAt,
      });
    }

    const skills: SkillRef[] = [];
    for (const k of src.skills) {
      const data = pack.skills.get(k.file);
      if (!data) continue;
      const id = newId('k_');
      const report = await checkSkill(new Map(data.files.map((f) => [f.path, f.body])), { autopilot: k.target === 'autopilot' });
      await putJson(keys.skillVersion(user, workshopId, id, k.version), { files: data.files, createdAt: data.createdAt ?? at, note: data.note ?? 'Imported', ...(data.model ? { model: data.model } : {}), report });
      skills.push({
        id, name: k.name, title: k.title, target: k.target, version: k.version, updatedAt: k.updatedAt ?? at,
        ...(k.contentVersion ? { contentVersion: k.contentVersion } : {}),
        ...(k.suggestionId ? { suggestionId: k.suggestionId } : {}), ...(k.model ? { model: k.model } : {}),
        ...(k.summary ? { summary: k.summary } : {}), ...(k.locale ? { locale: k.locale as Locale } : {}), ...(k.imported ? { imported: k.imported } : {}),
        check: { errors: report.errors.length, warnings: report.warnings.length, chars: report.chars, files: report.files },
      });
    }

    await updateWorkshop(user, workshopId, (w) => {
      Object.assign(w, {
        analysedAt: src.analysedAt, analysisModel: src.analysisModel, locale: src.locale, summary: src.summary, questions: src.questions,
        asIs: src.asIs, toBe: src.toBe, diagnosis: src.diagnosis, case: src.case, caseHistory: src.caseHistory,
        qualification: src.qualification, suggestions, toolNeeds: src.toolNeeds, servers, skills,
      } satisfies Partial<Workshop>);
      if (src.plugin?.name) w.plugin = { id: pluginId(user.partition, workshopId), version: '1.0.0', name: src.plugin.name };
      if (src.deck) {
        // A story that matched its workshop still matches the copy (only ids and tokens changed); a stale one stays stale.
        const deck = src.deck as DeckStory;
        const fresh = deck.basis === deckBasis(src as unknown as Workshop, deck.locale);
        w.deck = { ...deck, basis: fresh ? deckBasis(w, deck.locale) : deck.basis };
      }
    });
    return { workshopId };
  } catch (error) {
    for (const token of created) await revokeDemoServer(token).catch(() => undefined);
    await remove(user, 'workshop', workshopId).catch(() => undefined);
    throw error;
  }
}
