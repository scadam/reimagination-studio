import { z } from 'zod';
import { CaseSchema, LegacyCaseSchema } from '../case/schema';
import { LOCALES, type Locale } from '../i18n/locales';
import { BLOCK_KINDS, LOGO_PATTERN } from '../mcp/apps';
import { DECK_NOTES, EVIDENCE_PURPOSES } from '../model';
import { PACK_BYTES, PACK_CHUNK } from './limits';

/**
 * A workshop pack: the handover zip, readable by people, plus a `studio/` folder the studio reads to
 * import the whole workshop for someone else. Everything in it is untrusted on the way in: it is size-limited before
 * and during decompression, validated against these schemas (unknown fields are dropped), and nothing in it ever names
 * a storage key — the importer makes new ids and new demo server tokens.
 */
export const PACK_FORMAT = 'reimagination-studio/workshop';
/** The version of the pack format this Studio writes, and the latest it imports: a pack of a later version is refused as newer. */
export const PACK_VERSION = 1;

/**
 * The most an import accepts, in bytes or in number: the zip and each upload part, its entries, the manifest, workshop, skill and server
 * files, everything decompressed together, and the evidence files, skills and servers.
 */
export const PACK_LIMITS = {
  /** The zip as uploaded, and one upload request. */
  bytes: PACK_BYTES,
  chunk: PACK_CHUNK,
  entries: 5000,
  manifest: 64 * 1024,
  workshop: 32 * 1024 * 1024,
  skill: 64 * 1024 * 1024,
  server: 32 * 1024 * 1024,
  /** Everything an import decompresses, all entries together. */
  read: 400 * 1024 * 1024,
  evidenceFiles: 200,
  skills: 50,
  servers: 20,
};
/** The import limits' shape, so that a pack can be read under smaller ones (the tests do). */
export type PackLimits = typeof PACK_LIMITS;

const text = (max = 2000) => z.string().max(max);
const id = z.string().min(1).max(100);
const list = <T extends z.ZodType>(item: T, max = 200) => z.array(item).max(max);
const iso = z.string().max(40).refine((s) => !Number.isNaN(Date.parse(s)), 'Not a date.');
const LOCALE_CODES = LOCALES.map((l) => l.code) as [Locale, ...Locale[]];
const locale = z.enum(LOCALE_CODES).optional().catch(undefined);
const color = (fallback: string) => z.string().regex(/^#[0-9a-fA-F]{6}$/).catch(fallback);
/** A path inside a skill package: relative, every segment named (no empty, hidden, `.` or `..` segments), the characters Cowork accepts. */
export const safeSkillPath = (p: string) =>
  p.length <= 200 && /^[A-Za-z0-9 ._\-/!()]+$/.test(p) && p.split('/').every((s) => s.length > 0 && !s.startsWith('.') && s.trim() === s);

/** The pack's studio/manifest.json: the format's name, its version and when it was exported. */
export const Manifest = z.object({ format: z.literal(PACK_FORMAT), version: z.number().int().min(1), exportedAt: iso.optional() });

const Lane = z.object({ id, label: text(300), kind: z.enum(['user', 'role', 'skill', 'workiq', 'system', 'file', 'connector']) });
const NodeKind = z.enum(['step', 'decision', 'skill', 'workiq', 'connector', 'mcp', 'file', 'user', 'system']);
const Diagram = z.object({
  lanes: list(Lane, 60),
  nodes: list(z.object({
    id, lane: id, kind: NodeKind, label: text(600), detail: text(4000).optional(), skill: text(200).optional(), tool: text(200).optional(),
    flags: list(z.enum(['bottleneck', 'waiting', 'rework', 'handoff', 'check', 'variation', 'removable']), 7).optional().catch(undefined),
    x: z.number().optional(), y: z.number().optional(),
  }), 400),
  edges: list(z.object({ id, from: id, to: id, label: text(400).optional() }), 800),
  grid: z.boolean().optional(),
});

/** Today's process through a Lean and Six Sigma lens: the problems, their evidence, the redesign, and how it is kept. */
const Diagnosis = z.object({
  outcome: text(1000),
  problems: list(z.object({
    id, kind: z.enum(['waiting', 'handoff', 'searching', 'rekeying', 'duplication', 'overprocessing', 'unused', 'backlog',
      'rework', 'bottleneck', 'timing', 'variation', 'late-defect', 'incomplete', 'unnecessary']),
    title: text(600), steps: list(text(600), 20),
    evidence: z.object({ class: z.enum(['observed', 'statement', 'calculated', 'hypothesis', 'assumption']), text: text(2000), source: text(1000).optional(), quote: text(2000).optional() }),
    cause: text(2000).optional(), redesign: z.enum(['remove', 'prevent', 'delegate', 'prepare', 'keep', 'control']), change: text(2000),
    outcomes: list(text(600), 12), question: text(2000).optional(),
  }), 20),
  human: list(text(1000), 20),
  controls: list(text(2000), 20),
});

/** A case in the current shape, or one from an older pack (converted when it is read). */
const Case = z.union([CaseSchema, LegacyCaseSchema]);

const Suggestion = z.object({
  id, name: text(120), title: text(400), job: text(8000),
  routing: z.enum(['cowork', 'app', 'copilot-studio', 'licence', 'person', 'cmr', 'autopilot']),
  recommended: z.enum(['cowork', 'app', 'copilot-studio', 'licence', 'person', 'cmr', 'autopilot']).optional(),
  triggers: list(text(1000), 40), inputs: list(text(1000), 40), outputs: list(text(1000), 40),
  routine: z.object({ trigger: text(300), delivery: text(300).optional(), followUp: text(400).optional(), stop: text(200).optional() }).optional(),
  steps: list(z.object({ text: text(4000), uses: z.enum(['workiq', 'cowork', 'mcp', 'human', 'judgement']), tool: text(200).optional() }), 80),
  conversion: z.object({ owner: text(600), measure: text(2000), period: text(400) }).optional(),
  builtins: list(text(200), 80), tools: list(text(200), 80),
  origin: z.literal('person').optional().catch(undefined), brief: text(4000).optional(), fittedAt: iso.optional().catch(undefined),
  // The pack paths of the evidence files the person attached to a skill they described.
  files: list(text(600), 20).optional().catch(undefined),
});
const ToolNeed = z.object({
  id, system: text(600), why: text(8000), alternative: text(8000).optional(),
  tools: list(z.object({
    name: text(200), description: text(4000), readOnly: z.boolean(),
    app: z.enum(['collect', 'review', 'present', 'record']).optional().catch(undefined),
  }), 80),
});

const uiUri = z.string().max(400).regex(/^ui:\/\/\S+$/);
const ServerTool = z.object({
  name: text(200), description: text(8000), readOnly: z.boolean().optional(),
  inputSchema: z.record(z.string(), z.unknown()).optional(), asks: text(2000).optional(), picks: list(text(200), 5).optional(),
  // The app a connected server's tool opens in Cowork.
  app: uiUri.optional(),
});
const ServerView = z.object({ title: text(400), purpose: text(40), tool: text(200), skill: text(200).optional(), moment: text(600).optional() });
/** A server as the workshop lists it. Demo servers point at their file; tokens and demo URLs are never in a pack. */
const ServerEntry = z.object({
  id, kind: z.enum(['demo', 'connected']), name: text(300), system: text(600).optional(),
  url: z.string().max(2000).optional(), toolNames: list(text(200), 120), tools: list(ServerTool, 120).optional(),
  views: list(ServerView, 40).optional(), needId: id.optional(), file: text(200).optional(),
  // A connected server's own apps, as its resources list names them.
  apps: list(z.object({ uri: uiUri, name: text(200), description: text(600).optional() }), 60).optional(),
  // A connected server's sign-in: the type and the registration's reference ID only, never a secret.
  auth: z.object({ type: z.enum(['None', 'OAuthPluginVault', 'ApiKeyPluginVault', 'DynamicClientRegistration', 'AzureKeyVault']), referenceId: text(128).optional() }).optional(),
});
const SkillEntry = z.object({
  name: text(120), title: text(400), target: z.enum(['cowork', 'app', 'copilot-studio', 'autopilot']), version: z.number().int().min(1).max(100_000),
  contentVersion: z.number().int().min(1).max(100_000).optional(),
  updatedAt: iso.optional(), suggestionId: id.optional(), model: text(200).optional(), summary: text(4000).optional(), imported: iso.optional(),
  locale, file: text(200),
}).refine((s) => s.contentVersion === undefined || s.contentVersion <= s.version, 'Skill content version exceeds package version.');

const Deck = z.object({
  title: text(400), subtitle: text(600), problem: text(400),
  heard: list(z.object({ headline: text(400), detail: text(1000), quote: text(1000).optional(), source: text(400).optional() }), 8),
  outcome: text(1000), investTitle: text(400).optional(), todayTitle: text(400), today: list(text(600), 8), agentTitle: text(400), withAgent: list(text(600), 8),
  skills: list(z.object({ name: text(120), summary: text(1000) }), 30),
  demo: list(z.object({ title: text(400), say: text(1000).optional(), shows: text(1000), skill: text(200).optional(), tool: text(200).optional(), view: text(400).optional() }), 10),
  next: list(z.object({ title: text(400), detail: text(1000) }), 8),
  notes: z.partialRecord(z.enum(DECK_NOTES), text(6000)),
  locale: z.enum(LOCALE_CODES),
  basis: text(80), createdAt: iso, model: text(200).optional(),
});

/** The pack's studio/workshop.json as an import accepts it: every field and list within its limit, unknown fields dropped. */
export const WorkshopFile = z.object({
  name: text(200),
  context: z.object({ customer: text(200), process: text(200) }),
  notes: text(400_000).default(''),
  evidence: list(z.object({ name: text(400), note: text(1000).default(''), file: text(600), purpose: z.enum(EVIDENCE_PURPOSES).optional() }), PACK_LIMITS.evidenceFiles),
  analysedAt: iso.optional(),
  analysisModel: text(200).optional(),
  locale,
  summary: z.object({ headline: text(4000), bullets: list(text(8000), 80), questions: list(text(4000), 100), builtins: list(text(200), 100) }).optional(),
  questions: list(z.object({
    id, text: text(4000), affects: list(z.enum(['case', 'skills', 'tools']), 3), answer: text(20_000).optional(), answeredAt: iso.optional(),
  }), 200).optional(),
  asIs: Diagram.optional(),
  toBe: Diagram.optional(),
  diagnosis: Diagnosis.optional().catch(undefined),
  qualification: z.object({ route: z.enum(['chat', 'clarify', 'person', 'copilot-studio']), reason: text(4000), next: text(4000) }).optional(),
  case: Case.optional(),
  caseHistory: list(Case, 50).optional(),
  suggestions: list(Suggestion, 60).default([]),
  toolNeeds: list(ToolNeed, 40).default([]),
  servers: list(ServerEntry, PACK_LIMITS.servers).default([]),
  skills: list(SkillEntry, PACK_LIMITS.skills).default([]),
  plugin: z.object({ name: text(200).optional() }).optional(),
  deck: Deck.optional(),
});
/** The workshop file as validated. */
export type WorkshopFile = z.infer<typeof WorkshopFile>;

/** One skill: the files of its current version (binary assets as data URLs, as the studio stores them). */
export const SkillFileData = z.object({
  files: list(z.object({ path: z.string().refine(safeSkillPath, 'Unsafe path.'), body: z.string().max(8 * 1024 * 1024) }), 40)
    .refine((files) => files.some((f) => f.path === 'SKILL.md'), 'No SKILL.md.')
    .refine((files) => new Set(files.map((f) => f.path)).size === files.length, 'Duplicate paths.'),
  note: text(2000).optional(),
  createdAt: iso.optional(),
  model: text(200).optional(),
});
/** One skill's file as validated. */
export type SkillFileData = z.infer<typeof SkillFileData>;

const Row = z.record(z.string().max(200), z.unknown());
const Dataset = z.record(z.string().min(1).max(200), list(Row, 20_000));
const DemoTool = z.object({
  name: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
  title: text(300).optional(),
  description: text(8000),
  inputSchema: z.object({
    type: z.literal('object'),
    properties: z.record(z.string().max(200), z.looseObject({ type: z.string().max(40).optional(), description: text(4000).optional() })),
    required: list(text(200), 100).optional(),
  }),
  readOnly: z.boolean(),
  destructive: z.boolean().optional(),
  // Operations are declarative and run only over the server's own dataset; the executor refuses anything it cannot do.
  op: z.looseObject({ kind: z.enum(['search', 'get', 'aggregate', 'create', 'update', 'action', 'stage', 'bundle']) }),
  example: z.record(z.string(), z.unknown()).default({}),
  ask: z.object({
    message: text(2000),
    fields: list(z.object({
      arg: text(200), title: text(400), type: z.enum(['string', 'number', 'integer', 'boolean', 'date']),
      description: text(2000).optional(), options: list(text(400), 100).optional(), required: z.boolean().optional(),
      choices: z.object({
        collection: text(200), value: text(200), label: text(400).optional(),
        where: list(z.object({ field: text(200), equals: z.union([text(400), z.number(), z.boolean()]) }), 3).optional(),
        sort: z.object({ field: text(200), dir: z.enum(['asc', 'desc']) }).optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }).optional().catch(undefined),
    }), 5),
  }).optional(),
});
const Brand = z.object({
  name: text(200), primary: color('#2464B4'), accent: color('#123D70'), logoText: text(8),
  tagline: text(400).optional(), currency: z.string().regex(/^[A-Z]{3}$/).optional().catch(undefined),
  header: z.enum(['gradient', 'solid', 'light']).optional().catch(undefined), font: z.enum(['sans', 'serif']).optional().catch(undefined),
  logo: z.string().max(400_000).regex(LOGO_PATTERN).optional().catch(undefined),
});
const AppView = z.looseObject({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),
  title: text(400),
  subtitle: text(600).optional(),
  purpose: z.enum(['collect', 'review', 'present', 'record']).optional().catch(undefined),
  skill: text(200).optional(),
  moment: text(600).optional(),
  tools: list(text(200), 30),
  blocks: list(z.looseObject({ kind: z.enum(BLOCK_KINDS) }), 40).optional(),
});
/** A demo server: its tools, data (as generated and as it is now), branding and views. Never its token. */
export const ServerFileData = z.object({
  name: text(300),
  system: text(600),
  description: text(8000),
  tools: list(DemoTool, 80),
  seed: Dataset,
  data: Dataset,
  brand: Brand.optional(),
  views: list(AppView, 40).optional(),
  locale,
});
/** One demo server's file as validated. */
export type ServerFileData = z.infer<typeof ServerFileData>;
