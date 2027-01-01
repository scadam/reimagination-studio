import { readFile } from 'node:fs/promises';
import type { ElicitParams } from '../mcp/ask';
import { mediaFile, type MediaKind } from '../scenarios/catalog';
import { libraryCatalog, libraryFile } from '../scenario-library/catalog';
import { functionOf, gallery, inGalleryOrder, industryOf } from '../scenario-library/gallery';
import type { LibrarySkill } from '../scenario-library/types';
import { findSkill, searchSkills, type DemoDetails } from '../scenario-library/views';
import { CODES, ToolError } from './errors';

/** The key of the form prepare_cowork_demo asks, which its answer comes back under. */
export const DEMO_ASK = 'demo';
/** The most a part of a medium carries for the scenarios app, before base64. */
export const MEDIA_PART_BYTES = 384 * 1024;

type Args = Record<string, unknown>;
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Where the scenarios app opens: the whole library, an industry, a function, a search or one skill. */
export type OpenAt = { view: 'home' | 'industry' | 'function' | 'skill'; id?: string; query?: string };

/** Where browse_cowork_scenarios opens the app, and the skills there in the gallery's order (for the model's one-line summary). */
export async function openAt(a: Args): Promise<{ at: OpenAt; label: string; matches: LibrarySkill[] }> {
  const lib = await libraryCatalog();
  const all = inGalleryOrder(lib.catalog.skills);
  const skill = findSkill(lib, { skill: text(a.skill, 100), scenario_id: text(a.scenario_id, 100) });
  if (skill) return { at: { view: 'skill', id: skill.skill }, label: skill.title, matches: [skill] };
  const industry = text(a.industry, 80);
  if (industry) {
    const i = industryOf(industry);
    const there = all.filter((s) => industryOf(s.industry).id === i.id);
    if (there.length) return { at: { view: 'industry', id: i.id }, label: i.name, matches: there };
  }
  const fn = gallery().functions.find((f) => f.id === text(a.function, 60));
  if (fn) return { at: { view: 'function', id: fn.id }, label: fn.name, matches: all.filter((s) => functionOf(s).id === fn.id) };
  const query = text(a.query, 100);
  if (query) return { at: { view: 'home', query }, label: `“${query}”`, matches: searchSkills(all, query) };
  return { at: { view: 'home' }, label: '', matches: [] };
}

/** The details a demo is built for, from the call's arguments (and a form's answer, merged in). */
export function demoDetails(a: Args): DemoDetails {
  return {
    customer_name: text(a.customer_name, 120),
    ...(text(a.persona_role, 120) ? { persona_role: text(a.persona_role, 120) } : {}),
    ...(text(a.business_unit, 120) ? { business_unit: text(a.business_unit, 120) } : {}),
    ...(typeof a.notes === 'string' && a.notes.trim() ? { notes: a.notes.trim().slice(0, 4000) } : {}),
    ...(a.stage === 'post_workshop' || a.stage === 'pre_workshop' ? { stage: a.stage } : {}),
    ...(typeof a.look_in_microsoft_365 === 'boolean' ? { look_in_microsoft_365: a.look_in_microsoft_365 } : {}),
  };
}

/**
 * The form prepare_cowork_demo asks when the call leaves out the organisation: flat, five fields at most, as Cowork shows forms. `titled`
 * writes the stage as a titled single-select list (MCP 2025-11-25); earlier clients read enum with enumNames.
 */
export function demoForm(s: LibrarySkill, a: Args, titled: boolean): ElicitParams {
  const stages = [{ const: 'pre_workshop', title: 'Before meeting the team' }, { const: 'post_workshop', title: 'After meeting the team' }];
  return {
    message: `Who is the demo of “${s.title}” for? Reimagination Studio then writes the solution brief and builds the workshop, the skills, the demo servers, the deck and the plugin.`,
    requestedSchema: {
      type: 'object',
      properties: {
        customer_name: { type: 'string', title: 'Organisation', description: 'The organisation the demo is for.', ...(text(a.customer_name, 120) ? { default: text(a.customer_name, 120) } : {}) },
        persona_role: { type: 'string', title: 'Persona to target', description: 'A role, not a person.', default: text(a.persona_role, 120) || s.persona },
        notes: { type: 'string', title: 'What you know', description: 'Meetings, emails, documents, volumes, KPIs, the buyer. Roles, not names.', ...(text(a.notes, 4000) ? { default: text(a.notes, 4000) } : {}) },
        stage: titled
          ? { type: 'string', title: 'Stage', oneOf: stages, default: a.stage === 'post_workshop' ? 'post_workshop' : 'pre_workshop' }
          : { type: 'string', title: 'Stage', enum: stages.map((x) => x.const), enumNames: stages.map((x) => x.title), default: a.stage === 'post_workshop' ? 'post_workshop' : 'pre_workshop' },
        look_in_microsoft_365: { type: 'boolean', title: 'Look in my mail, meetings and files for this organisation', default: a.look_in_microsoft_365 === true },
      },
      required: ['customer_name'],
    },
  };
}

const bytesOf = new Map<string, Buffer>();

/** A medium's bytes and type: a library file (kind library, name <skill>/<file>), or one of the industry scenarios' media. */
async function mediumOf(kind: string, name: string): Promise<{ bytes: Buffer; mime: string } | null> {
  if (kind === 'library') {
    const [skill, file, ...rest] = name.split('/');
    if (!skill || !file || rest.length) return null;
    const got = await libraryFile(skill, file);
    return got ? { bytes: got.bytes, mime: got.mime } : null;
  }
  const file = mediaFile(kind as MediaKind, name);
  if (!file) return null;
  const key = 'text' in file ? `${kind}/${name}` : file.path;
  let bytes = bytesOf.get(key);
  if (!bytes) { bytes = 'text' in file ? Buffer.from(file.text, 'utf8') : await readFile(file.path); bytesOf.set(key, bytes); }
  return { bytes, mime: file.mime };
}

/**
 * A part of a medium for the scenarios app, in base64, where its frame cannot load the medium from its link: a library skill's file
 * (its movie, poster or "What Cowork did" page), or, for the industry scenarios' films, a sound track, still, font or SKILL.md.
 */
export async function mediaPart(kind: unknown, name: unknown, offset: number) {
  const got = typeof kind === 'string' && typeof name === 'string' ? await mediumOf(kind, name) : null;
  if (!got) {
    throw new ToolError(CODES.NOT_FOUND, `There is no ${kind === 'library' ? 'library file' : 'scenario medium'} ${String(name)}.`,
      kind === 'library' ? 'Name a skill\'s file as <skill>/<file>, for example board-and-committee-papers/movie.html (get_cowork_scenario lists them).' : 'Take the name from get_cowork_scenario.');
  }
  const { bytes, mime } = got;
  if (!Number.isInteger(offset) || offset < 0 || offset > bytes.length) throw new ToolError(CODES.VALIDATION_FAILED, `offset must be between 0 and ${bytes.length}.`);
  const part = bytes.subarray(offset, offset + MEDIA_PART_BYTES);
  const next = offset + part.length;
  return { kind, name, mime, total_bytes: bytes.length, offset, bytes: part.length, next_offset: next, done: next >= bytes.length, data: part.toString('base64') };
}
