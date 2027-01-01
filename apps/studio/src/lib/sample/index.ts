import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createCustomer, createProcess, createWorkshop, keys, newId, readTree, remove, serialise, updateTree, updateWorkshop } from '../data';
import { deckBasis } from '../deck/basis';
import { publicOrigin, repoPath } from '../env';
import { addEvidence } from '../evidence';
import { filmPartKey, MIME, type FilmPart } from '../film/render';
import type { User } from '../identity/session';
import type { Locale } from '../i18n/locales';
import { filmKey, kitBasis } from '../kit/basis';
import type { Case, ConnectorAuth, DeckStory, DemoKit, Diagnosis, Diagram, Grounding, OpenQuestion, Research, ServerApp, ServerRef, ServerTool, SkillFile, SkillRef, SkillSuggestion, Summary, ToolNeed } from '../model';
import { demoUrl, newToken, revokeDemoServer, saveDemoServer, toolSummary, viewSummaries } from '../mcp/servers';
import type { AppView, Brand } from '../mcp/apps';
import type { Dataset, DemoTool } from '../mcp/types';
import { putJson, store } from '../store';
import { checkSkill } from '../forge/check';
import { frameSample } from './experience';

/** The fully worked Adventure Works sample every user receives (fictional data throughout). */
export type SampleWorkshop = {
  name: string;
  notes: string;
  evidence: { name: string; file: string; note: string }[];
  summary?: Summary;
  questions?: OpenQuestion[];
  asIs?: Diagram;
  toBe?: Diagram;
  case?: Case;
  research?: Research;
  /** How this kind of process works, from authoritative sources and Microsoft Learn, as the analysis was grounded in it (samples since 2.7). */
  grounding?: Grounding;
  diagnosis?: Diagnosis;
  suggestions: SkillSuggestion[];
  toolNeeds: ToolNeed[];
  servers: { needId?: string; name: string; system: string; description: string; tools: DemoTool[]; data: Dataset; brand?: Brand; views?: AppView[] }[];
  /** Real MCP servers the workshop is connected to, with their tools and apps as they were listed (the sample's need no sign-in). */
  connected?: { needId?: string; name: string; system?: string; url: string; auth?: ConnectorAuth; tools: ServerTool[]; apps?: ServerApp[] }[];
  skills: { name: string; title: string; target: SkillRef['target']; suggestionId?: string; summary?: string; locale?: Locale; files: SkillFile[] }[];
  /** The slides' words and the demo design (with its film), as the Export menu and the Demo tab use them. */
  deck?: DeckStory;
  demoKit?: DemoKit;
  locale?: Locale;
  analysisDepth?: 'quick' | 'full';
  /** The film's media beside the fixture (`<dir>/sound.m4a`, `poster.jpg`, `film.mp4`), made from `demoKit`. */
  film?: { dir: string; parts: FilmPart[] };
};
/** The sample's manifest (sample.json): its version, the organisation's name and its processes, each with its workshop's fixture. */
export type SampleManifest = {
  version: string;
  customer: string;
  processes: { name: string; workshop?: string }[];
};

const DIR = () => repoPath('fixtures', 'adventure-works');
/** The film's media files beside a fixture, by part. */
export const FILM_FILE: Record<FilmPart, string> = { sound: 'sound.m4a', poster: 'poster.jpg', video: 'film.mp4' };

function manifest(): SampleManifest | null {
  const file = path.join(DIR(), 'sample.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as SampleManifest) : null;
}

/** The address the invoices workshop's fixture gives its Coupa simulator, which answers nobody. */
export const COUPA_PLACEHOLDER = 'https://coupa-simulator.example.com/coupa/mcp';

/**
 * One workshop fixture from fixtures/adventure-works, which the sample and the scenario library start from. A Studio with a Coupa
 * simulator of its own names it in STUDIO_SAMPLE_COUPA_URL (docs/configuration.md), and the invoices workshop is then connected to it.
 */
export function readFixture(file: string): SampleWorkshop {
  const text = readFileSync(path.join(DIR(), file), 'utf8');
  const simulator = process.env.STUDIO_SAMPLE_COUPA_URL?.trim();
  return JSON.parse(simulator?.startsWith('https://') ? text.replaceAll(COUPA_PLACEHOLDER, simulator) : text) as SampleWorkshop;
}

/**
 * Fills a workshop with what a fixture holds: its analysis, plan, skills (every version checked) and demo servers, each with a token of
 * its own. The sample gives every person this, and the scenario library starts from the same fixtures.
 */
export async function populateWorkshop(user: User, workshopId: string, fixture: SampleWorkshop, options: { serverDays?: number; note?: string } = {}): Promise<void> {
  const servers: ServerRef[] = [];
  try {
    for (const s of fixture.servers) {
      const token = newToken();
      const at = new Date().toISOString();
      const expiresAt = new Date(Date.now() + (options.serverDays ?? 365) * 86_400_000).toISOString();
      await saveDemoServer({
        token, partition: user.partition, workshopId, name: s.name, system: s.system, description: s.description,
        createdAt: at, expiresAt, tools: s.tools, seed: s.data, data: JSON.parse(JSON.stringify(s.data)), calls: 0,
        ...(s.brand ? { brand: s.brand } : {}), ...(s.views?.length ? { views: s.views } : {}),
      });
      servers.push({
        id: newId('m_'), kind: 'demo', name: s.name, system: s.system, url: demoUrl(token, publicOrigin()), token,
        toolNames: s.tools.map((t) => t.name), tools: s.tools.map(toolSummary), views: viewSummaries(s.views),
        ...(s.needId ? { needId: s.needId } : {}), createdAt: at, expiresAt,
      });
    }
    const skills: SkillRef[] = [];
    // A real system the workshop is connected to (the sample's needs no sign-in): every copy points at the same server.
    for (const c of fixture.connected ?? []) {
      servers.push({
        id: newId('m_'), kind: 'connected', name: c.name, ...(c.system ? { system: c.system } : {}), url: c.url,
        toolNames: c.tools.map((t) => t.name), tools: c.tools, ...(c.apps?.length ? { apps: c.apps } : {}), ...(c.needId ? { needId: c.needId } : {}), createdAt: new Date().toISOString(),
        ...(c.auth && c.auth.type !== 'None' ? { auth: c.auth } : {}),
      });
    }
    for (const k of fixture.skills) {
      const id = newId('k_');
      const report = await checkSkill(new Map(k.files.map((f) => [f.path, f.body])));
      await putJson(keys.skillVersion(user, workshopId, id, 1), { files: k.files, createdAt: new Date().toISOString(), note: options.note ?? 'Sample', report });
      skills.push({
        id, name: k.name, title: k.title, target: k.target, version: 1, updatedAt: new Date().toISOString(),
        ...(k.suggestionId ? { suggestionId: k.suggestionId } : {}), ...(k.summary ? { summary: k.summary } : {}), ...(k.locale ? { locale: k.locale } : {}),
        check: { errors: report.errors.length, warnings: report.warnings.length, chars: report.chars, files: report.files },
      });
    }
    // The film's media, as the Demo tab and the deck read them: kept with the workshop under the design's film key.
    const kit = fixture.demoKit;
    const media = kit?.media && fixture.film && kit.media.key === filmKey(kit) ? kit.media : undefined;
    let copied: FilmPart[] = [];
    if (kit && media && fixture.film) {
      for (const part of fixture.film.parts) {
        const file = path.join(DIR(), fixture.film.dir, FILM_FILE[part]);
        if (!existsSync(file)) continue;
        await store().putBytes(filmPartKey(user, workshopId, media.key, part), readFileSync(file), MIME[part]);
        copied.push(part);
      }
      if (!copied.includes('sound') || !copied.includes('poster')) copied = [];
    }
    await updateWorkshop(user, workshopId, (w) => {
      Object.assign(w, {
        summary: fixture.summary, asIs: fixture.asIs, toBe: fixture.toBe, case: fixture.case,
        suggestions: fixture.suggestions, toolNeeds: fixture.toolNeeds, servers, skills,
        // A fixture still waiting for its first analysis (a new sample being built) is given out unanalysed.
        ...(fixture.summary ? { analysedAt: new Date().toISOString(), analysisModel: 'sample' } : {}),
      });
      if (fixture.questions) w.questions = fixture.questions;
      if (fixture.research) w.research = fixture.research;
      if (fixture.grounding) w.grounding = fixture.grounding;
      if (fixture.diagnosis) w.diagnosis = fixture.diagnosis;
      if (fixture.locale) w.locale = fixture.locale;
      if (fixture.analysisDepth) w.analysisDepth = fixture.analysisDepth;
      // The words and the design were made from this very workshop: they describe it still, with its own skills and servers.
      if (fixture.deck) w.deck = { ...fixture.deck, basis: deckBasis(w, fixture.deck.locale) };
      if (kit) {
        const { media: _media, ...design } = kit;
        // The sample's films were drawn without a brand, and Adventure Works has none (no theme of its own, no logo): ready for the deck as they are.
        const kept = copied.length ? { ...media!, brand: media!.brand ?? '', ...(copied.includes('video') ? {} : { video: undefined }) } : undefined;
        w.demoKit = { ...design, basis: kitBasis(w, kit.locale), ...(kept ? { media: kept } : {}) };
      }
    });
  } catch (error) {
    // The servers belong to no workshop until the last step, so deleting the workshop would not take them down.
    await Promise.all(servers.filter((s) => s.token).map((s) => revokeDemoServer(s.token!).catch(() => undefined)));
    throw error;
  }
}

/**
 * Gives the person the sample afresh: any sample organisation they have is deleted with all its work, the organisation, its processes and its
 * workshops (evidence, analysis, skills, demo servers) are made again from the fixtures, and the tree records the sample's version.
 */
export async function seedSample(user: User): Promise<void> {
  const m = manifest();
  if (!m) return;
  const tree = await readTree(user);
  for (const c of tree.customers.filter((x) => x.sample)) await remove(user, 'customer', c.id);
  const customer = await createCustomer(user, m.customer, true);
  for (const p of m.processes) {
    const process = await createProcess(user, customer.id, p.name);
    if (!p.workshop) continue;
    const fixture = frameSample(readFixture(p.workshop));
    const workshop = await createWorkshop(user, process.id, fixture.name, { sample: true, notes: fixture.notes });
    for (const e of fixture.evidence) {
      const bytes = readFileSync(path.join(DIR(), e.file));
      await addEvidence(user, workshop.id, e.name, bytes, e.note);
    }
    await populateWorkshop(user, workshop.id, fixture);
  }
  await updateTree(user, (t) => { t.sampleVersion = m.version; });
}

/** Give every user the current sample once; a new sample version replaces the old sample organisation. */
export async function ensureSample(user: User): Promise<void> {
  const m = manifest();
  if (!m) return;
  const tree = await readTree(user);
  if (tree.sampleVersion === m.version) return;
  await serialise(`sample:${user.partition}`, async () => {
    const again = await readTree(user);
    if (again.sampleVersion === m.version) return;
    await seedSample(user);
  });
}

// The workspaces this process has seen at the current sample version, so a tool call reads the tree for it only once.
const checked = new Set<string>();

/**
 * Before one of the Studio's MCP tools works in a workspace: a person who has the sample already is given its current version, as
 * opening the Studio does, so someone who works only from Cowork has it too. Someone who has never had the sample is left without one.
 */
export async function refreshSample(user: User): Promise<void> {
  const m = manifest();
  if (!m) return;
  const key = `${user.partition}|${m.version}`;
  if (checked.has(key)) return;
  const tree = await readTree(user);
  if (tree.sampleVersion && tree.sampleVersion !== m.version) await ensureSample(user);
  if (checked.size >= 10_000) checked.clear();
  checked.add(key);
}
