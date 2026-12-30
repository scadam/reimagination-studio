import { createHash } from 'node:crypto';
import JSZip from 'jszip';
import { updateWorkshop } from '../data';
import { readVersion } from '../forge';
import { decodeAsset, isBinary } from '../forge/assets';
import type { User } from '../identity/session';
import { pluginSkill, type ConnectorAuth, type ServerRef, type SkillFile, type SkillRef, type Workshop } from '../model';
import { demoUrl } from '../mcp/servers';
import { publicOrigin } from '../env';
import { tFor } from '../i18n/catalogs';
import { DEFAULT_LOCALE, type Locale } from '../i18n/locales';
import { fitText } from '../text-fit';
import { colorIcon, outlineIcon } from './icons';

function guidFrom(seed: string): string {
  const h = createHash('sha256').update(seed).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
/** A plugin's id is the person's and the workshop's own, so an imported workshop's plugin never replaces the original. */
export const pluginId = (partition: string, workshopId: string) => guidFrom(`${partition}:${workshopId}:plugin`);

/** Ids stay ASCII kebab-case; file names keep letters in any script. */
const kebab = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
/** A name made fit for a file name: letters and digits in any script, joined by hyphens, in lower case, at most 60 characters. */
export const fileSlug = (s: string) => s.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 60);
const chars = (s: string) => [...s].length;
/**
 * A manifest field within its schema limit: the first of the candidates that fits whole. Only when none does is the first shortened, at a
 * word and with an ellipsis: a name or a label, which Cowork shows in full elsewhere (the plugin's full name and description).
 */
function within(limit: number, ...candidates: (string | undefined)[]): string {
  const list = candidates.map((c) => c?.trim().replace(/\s+/g, ' ')).filter((c): c is string => Boolean(c));
  const whole = list.find((c) => chars(c) <= limit);
  if (whole !== undefined) return whole;
  const first = list[0] ?? '';
  let out = '';
  for (const word of first.split(' ')) {
    const next = out ? `${out} ${word}` : word;
    if (chars(next) > limit - 1) break;
    out = next;
  }
  return `${(out || [...first].slice(0, limit - 1).join('')).replace(/[\s,;:·–—-]+$/u, '')}…`;
}

/** A skill as it goes into a download: its record and the files of its current version. */
export type PackSkill = { ref: SkillRef; files: SkillFile[] };

/** The chosen skills of a workshop (all of them when none is named), each with the files of its current version. */
export async function loadSkills(user: User, workshop: Workshop, ids: string[]): Promise<PackSkill[]> {
  const chosen = ids.length ? workshop.skills.filter((s) => ids.includes(s.id)) : workshop.skills;
  if (ids.length && chosen.length !== new Set(ids).size) throw new Error('Skill not found.');
  return Promise.all(chosen.map(async (ref) => ({ ref, files: (await readVersion(user, workshop.id, ref.id, ref.version)).files })));
}

/** Binary assets (data URLs) go into the zip as bytes. */
const content = (body: string) => (isBinary(body) ? decodeAsset(body).bytes : body);

/** A skill's folder name in a package: the name its SKILL.md declares, else the name it was saved under. */
export const skillName = (s: PackSkill) => (s.files.find((f) => f.path === 'SKILL.md')?.body.match(/^name:\s*["']?([a-z0-9-]+)/m)?.[1]) ?? s.ref.name;

/** Cowork takes at most this many skills and connectors in one plugin. */
export const PLUGIN_SKILL_LIMIT = 20;
export const PLUGIN_CONNECTOR_LIMIT = 10;

/** One folder per skill name: if a name was forged twice, the latest wins. */
export const distinctSkills = (chosen: PackSkill[]): PackSkill[] =>
  [...new Map([...chosen].sort((a, b) => a.ref.updatedAt.localeCompare(b.ref.updatedAt)).map((s) => [skillName(s), s] as const)).values()];

/**
 * A Cowork plugin carries Cowork skills and Autopilots' skills (the same plugin skills, written for unattended runs): an app skill (Word,
 * Excel or PowerPoint) and a Copilot Studio skill ship apart.
 */
export const coworkSkills = (skills: PackSkill[]): PackSkill[] => skills.filter((s) => pluginSkill(s.ref));

/** The servers whose tools the skills call. The eval cases under dev/ count only when they ship in the package. */
export function serversUsed(workshop: Workshop, skills: PackSkill[], dev = true): ServerRef[] {
  const text = skills.flatMap((s) => s.files.filter((f) => (dev || !f.path.startsWith('dev/')) && !isBinary(f.body)).map((f) => f.body)).join('\n');
  return workshop.servers.filter((server) => server.toolNames.some((t) => new RegExp(`\\b${t}\\b`).test(text)));
}

function serverUrl(server: ServerRef): string {
  return server.kind === 'demo' && server.token ? demoUrl(server.token, publicOrigin()) : server.url;
}

/** A demo server never needs sign-in; a connected one signs in as it was set up to (its registration's reference ID, never a secret). */
export function connectorAuth(server: ServerRef): ConnectorAuth {
  const a = server.kind === 'connected' ? server.auth : undefined;
  return a && a.type !== 'None' && a.referenceId ? { type: a.type, referenceId: a.referenceId } : { type: 'None' };
}

/** The connector entry a Cowork plugin carries for a server (manifest 1.29): its id, name, description, address and sign-in. */
export function connectorEntry(server: ServerRef, locale: Locale = DEFAULT_LOCALE, id?: string): ConnectorEntry {
  const t = tFor(locale);
  return {
    id: id ?? (kebab(server.name) || kebab(server.system ?? '') || 'connector'),
    displayName: within(64, server.name, server.system),
    description: fitText(server.kind === 'demo' ? t('export.demoConnector', { system: server.system ?? t('export.systemOfRecord') }) : t('export.mcpConnector', { name: server.name }), 250, 250),
    toolSource: { remoteMcpServer: { mcpServerUrl: serverUrl(server), authorization: connectorAuth(server) } },
  };
}

/** One file of a plugin or bundle: its path in the zip, and its text or bytes. */
export type PluginFile = { path: string; body: string | Buffer };
/** The plugin a workshop keeps: an id that stays the same, and the version and name last recorded. */
export type PluginIdentity = NonNullable<Workshop['plugin']>;
/** The entry a plugin's manifest carries for one MCP server: its id, names, address and how Cowork signs in to it. */
export type ConnectorEntry = {
  id: string;
  displayName: string;
  description: string;
  toolSource: { remoteMcpServer: { mcpServerUrl: string; authorization: ConnectorAuth } };
};
/** A Cowork plugin's manifest.json (manifest 1.29): its identity, developer, names, descriptions, icons, skill folders and connectors. */
export type PluginManifest = {
  $schema: string;
  manifestVersion: '1.29';
  version: string;
  id: string;
  developer: { name: string; websiteUrl: string; privacyUrl: string; termsOfUseUrl: string };
  name: { short: string; full: string };
  description: { short: string; full: string };
  icons: { color: string; outline: string };
  accentColor: string;
  agentSkills: { folder: string }[];
  agentConnectors?: ConnectorEntry[];
};

/** Keeps the plugin's id on the workshop and records the version and name the caller chooses. */
export function recordPlugin(user: User, workshopId: string, next: (current: PluginIdentity | undefined) => Pick<PluginIdentity, 'version' | 'name'>): Promise<PluginIdentity> {
  return updateWorkshop(user, workshopId, (w) => {
    w.plugin = { id: w.plugin?.id ?? pluginId(user.partition, w.id), ...next(w.plugin) };
    return w.plugin;
  });
}

/** What a plugin is assembled from: the workshop, its skills and servers, and the id, version, name and language to write. */
export type PluginParts = {
  workshop: Workshop;
  /** One per folder, in manifest order. */
  skills: PackSkill[];
  /** One connector each, in manifest order. */
  servers: ServerRef[];
  id: string;
  version: string;
  name: string;
  locale?: Locale;
  /** Ship the eval cases under dev/ (default true). */
  dev?: boolean;
};

/** A Cowork plugin's files: manifest (v1.29), icons, skill folders, connectors, and eval cases under dev/. */
export function assemblePlugin(parts: PluginParts): { files: PluginFile[]; manifest: PluginManifest } {
  const { workshop, skills, servers, version, name } = parts;
  const t = tFor(parts.locale ?? DEFAULT_LOCALE);
  const files: PluginFile[] = [];
  const folders: string[] = [];
  for (const skill of skills) {
    const folder = skillName(skill);
    folders.push(folder);
    for (const f of skill.files) {
      if (!f.path.startsWith('dev/')) files.push({ path: `skills/${folder}/${f.path}`, body: content(f.body) });
      else if (parts.dev !== false) files.push({ path: `dev/${folder}/${f.path.slice(4)}`, body: content(f.body) });
    }
  }
  const ids = new Set<string>();
  // Manifest 1.29 connectors are URL-only: Cowork lists the tools (and MCP App views) live from the server.
  const connectors = servers.map((server, n): ConnectorEntry => {
    // A name with no ASCII letters (for example in Japanese) falls back to the system, then to a numbered id.
    const base = kebab(server.name) || kebab(server.system ?? '') || `connector-${n + 1}`;
    let id = base;
    for (let k = 2; ids.has(id); k++) id = `${base.slice(0, 56)}-${k}`;
    ids.add(id);
    return connectorEntry(server, parts.locale, id);
  });
  const titles = skills.map((s) => s.ref.title).join(', ');
  const { customer, process } = workshop.context;
  const manifest: PluginManifest = {
    $schema: 'https://developer.microsoft.com/json-schemas/teams/v1.29/MicrosoftTeams.schema.json',
    manifestVersion: '1.29',
    version,
    id: parts.id,
    developer: {
      name: within(32, t('export.developer', { customer }), customer),
      websiteUrl: 'https://www.microsoft.com/microsoft-365/copilot',
      privacyUrl: 'https://privacy.microsoft.com/privacystatement',
      termsOfUseUrl: 'https://www.microsoft.com/legal/terms-of-use',
    },
    name: { short: within(30, name, process, customer), full: within(100, name, `${customer} — ${process}`, process) },
    description: {
      short: within(80, t('export.pluginShort', { count: skills.length, titles }), t('export.pluginShortFor', { count: skills.length, process }), t('export.pluginShortFor', { count: skills.length, process: customer })),
      // Whole sentences: a long list of skills ends after the last one that fits.
      full: fitText(`${t('export.pluginFull', { name, skills: skills.map((s) => `${s.ref.title}${s.ref.summary ? ` — ${s.ref.summary}` : ''}`).join(' ') })} ${connectors.length ? t('export.connectors', { names: servers.map((s) => s.name).join(', ') }) : t('export.noConnectors')}`, 4000, 4000),
    },
    icons: { color: 'color.png', outline: 'outline.png' },
    accentColor: '#123D70',
    agentSkills: folders.map((f) => ({ folder: `./skills/${f}` })),
    ...(connectors.length ? { agentConnectors: connectors } : {}),
  };
  files.push({ path: 'manifest.json', body: JSON.stringify(manifest, null, 2) }, { path: 'color.png', body: colorIcon() }, { path: 'outline.png', body: outlineIcon() });
  return { files, manifest };
}

/** The files packed into one zip, compressed. */
export async function zipFiles(files: PluginFile[]): Promise<Buffer> {
  const zip = new JSZip();
  for (const f of files) zip.file(f.path, f.body);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

/** The web export: a Cowork plugin of the chosen skills, its patch version raised on every download. */
export async function coworkPlugin(user: User, workshop: Workshop, chosen: PackSkill[], options: { name?: string; locale?: Locale } = {}): Promise<{ zip: Buffer; fileName: string }> {
  if (!coworkSkills(chosen).length) throw new Error(chosen.length ? 'Choose at least one Cowork skill: skills for Word, Excel or PowerPoint download on their own.' : 'Create at least one skill first.');
  const skills = distinctSkills(coworkSkills(chosen));
  if (skills.length > PLUGIN_SKILL_LIMIT) throw new Error(`More than ${PLUGIN_SKILL_LIMIT} skills (${skills.length}): Cowork allows ${PLUGIN_SKILL_LIMIT}.`);
  const servers = serversUsed(workshop, skills);
  if (servers.length > PLUGIN_CONNECTOR_LIMIT) throw new Error(`More than ${PLUGIN_CONNECTOR_LIMIT} connectors (${servers.length}): Cowork allows ${PLUGIN_CONNECTOR_LIMIT}.`);
  const plugin = await recordPlugin(user, workshop.id, (current) => {
    const [major, minor, patch] = (current?.version ?? '1.0.0').split('.').map(Number);
    return { version: current ? `${major}.${minor}.${patch + 1}` : '1.0.0', name: options.name || current?.name };
  });
  const name = options.name?.trim() || plugin.name || `${workshop.context.customer} ${workshop.context.process}`;
  const { files } = assemblePlugin({ workshop, skills, servers, id: plugin.id, version: plugin.version, name, locale: options.locale });
  return { zip: await zipFiles(files), fileName: `${fileSlug(name) || 'plugin'}-${plugin.version}.zip` };
}

/** Copilot Studio: one zip per skill (SKILL.md at the root), bundled together with setup notes. */
export async function copilotStudioBundle(workshop: Workshop, skills: PackSkill[], locale: Locale = DEFAULT_LOCALE): Promise<{ zip: Buffer; fileName: string }> {
  if (!skills.length) throw new Error('Create at least one skill first.');
  const t = tFor(locale);
  const servers = serversUsed(workshop, skills);
  return {
    zip: await bundle(skills, [
      `# ${workshop.context.customer} — ${workshop.context.process}`,
      '', t('export.studioUpload'),
      t('export.studioWorkIq'),
      '', ...servers.map((s) => `- ${s.name}: ${serverUrl(s)}${s.kind === 'demo' ? ` ${t('export.studioDemo')}` : ''}`),
    ].join('\n')),
    fileName: `${fileSlug(workshop.context.process) || 'skills'}-copilot-studio-skills.zip`,
  };
}

/** Skills for Word, Excel or PowerPoint: one zip per skill (SKILL.md at the root), with how to add them in the app. */
export async function appSkillsBundle(workshop: Workshop, skills: PackSkill[], locale: Locale = DEFAULT_LOCALE): Promise<{ zip: Buffer; fileName: string }> {
  const apps = skills.filter((s) => s.ref.target === 'app');
  if (!apps.length) throw new Error('Create a skill for Word, Excel or PowerPoint first.');
  const t = tFor(locale);
  return {
    zip: await bundle(apps, [`# ${workshop.context.customer} — ${workshop.context.process}`, '', t('export.appUpload')].join('\n')),
    fileName: `${fileSlug(workshop.context.process) || 'skills'}-app-skills.zip`,
  };
}

/** One zip per skill (its files at the root, evaluation cases beside it) and a README, in one zip. */
async function bundle(skills: PackSkill[], readme: string): Promise<Buffer> {
  const outer = new JSZip();
  for (const skill of skills) {
    const inner = new JSZip();
    for (const f of skill.files) if (!f.path.startsWith('dev/')) inner.file(f.path, content(f.body));
    outer.file(`${skillName(skill)}.zip`, await inner.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
    const evals = skill.files.find((f) => f.path.startsWith('dev/'));
    if (evals) outer.file(`${skillName(skill)}-eval-cases.md`, evals.body);
  }
  outer.file('README.md', readme);
  return outer.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
