import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { PROJECT_URL, projectDoc, repoPath } from './env';
import { frontMatter, SKILL_MD_LIMIT } from './forge/check';

/**
 * The Reimagination Studio plugin for Cowork, as source. It lives in plugins/reimagination-studio and ships in the image, and each
 * Studio packs it for itself (lib/plugin-offer.ts): the manifest has blanks for the Studio's address and its sign-in's registration.
 * `npm run plugin:build` makes the same zip on a developer's machine. This module reads the source, fills the blanks, checks the package
 * against the rules it is refused for at upload, and packs it the same way every time, so that the same source always gives the same zip.
 */
export const pluginSource = () => repoPath('plugins', 'reimagination-studio');

/** The connector to the studio's own MCP endpoint. */
export const STUDIO_CONNECTOR = 'reimagination-studio';

/** One file of the plugin package: its path in the zip and its bytes. */
export type PackageFile = { path: string; bytes: Buffer };

type Authorization = { type?: string; referenceId?: string };
type RemoteMcpServer = { mcpServerUrl?: string; authorization?: Authorization; mcpToolDescription?: { file?: string } };
/** A connector in the manifest (agentConnectors): its id, name and description, and the remote MCP server it reaches with its sign-in. */
export type PluginConnector = { id?: string; displayName?: string; description?: string; toolSource?: Record<string, unknown> & { remoteMcpServer?: RemoteMcpServer } };
/** The plugin's manifest.json, as far as the checks read it: the app package's fields, its skills, its connectors and its valid domains. */
export type PluginManifest = {
  $schema?: string; manifestVersion?: string; version?: string; id?: string; developer?: unknown; accentColor?: string;
  name?: { short?: string; full?: string }; description?: { short?: string; full?: string }; icons?: { color?: string; outline?: string };
  agentSkills?: { folder?: string }[]; agentConnectors?: PluginConnector[];
  /** Hosts the plugin's content may load from: Cowork filters an MCP App's CSP against them. */
  validDomains?: string[];
};
/** What the checks found: errors that would get the package refused at upload or break the release rules, warnings, and the manifest. */
export type PackageCheck = { errors: string[]; warnings: string[]; manifest?: PluginManifest };

const MB = 1024 * 1024;
// The Microsoft 365 app manifest schema (devPreview) and Cowork's plugin rules (Microsoft Learn, "Build plugins for Copilot Cowork"
// and "Configure remote MCP servers"; the Work IQ Dev Tools plugin reference): what a package is refused for at upload.
const LIMIT = {
  nameShort: 30, nameFull: 100, descriptionShort: 80, descriptionFull: 4000, skills: 20, companions: 20, companionBytes: 5 * MB,
  skillBytes: 10 * MB, skillDescription: 1024, connectors: 10, connectorId: 64, connectorName: 128, connectorDescription: 4000, url: 2048, referenceId: 128,
  validDomains: 16, developer: 32,
};
const HOST = /^(\*\.)?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;
const AUTH_TYPES = ['None', 'OAuthPluginVault', 'ApiKeyPluginVault', 'DynamicClientRegistration', 'AzureKeyVault', 'ConnectionVault'];
const REMOTE_KEYS = ['mcpServerUrl', 'mcpToolDescription', 'authorization'];
// Cowork refuses audio, video, archive and program files in a skill folder (1.0.1 moved the music from .opus and .zip to base64 JSON).
const REFUSED = /\.(opus|mp3|wav|m4a|aac|ogg|flac|mp4|mov|avi|mkv|webm|zip|7z|rar|tar|gz|tgz|exe|dll|so|dylib|msi|bin)$/i;
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VERSION = /^\d+\.\d+\.\d+$/;
const PLACEHOLDER = /^(<.*>|.*\{\{.*\}\}.*|replace.*|todo.*|your[-_ ].*|x{3,})$/i;
const ROOT_FILES = new Set(['manifest.json', 'README.md', 'CHANGELOG.md']);
// Files the editor or the operating system leaves behind, which never ship.
const JUNK = /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|~\$[^/]*|[^/]*\.swp)$/i;
// Shipped with LF line ends whatever the editor saved: the scripts' #! lines need it, and the bytes stay the same on every machine.
const TEXT = /\.(md|txt|json|py|js|mjs|ts|csv|tsv|ya?ml|html?|xml|svg)$/i;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const byPath = (a: { path: string }, b: { path: string }) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
const toLf = (bytes: Buffer) => (bytes.includes(13) ? Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'), 'utf8') : bytes);
/** A size for a message: "1.5 MB" from a megabyte up, otherwise kilobytes rounded up ("12 KB"). */
export const sizeText = (bytes: number) => (bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`);

/** Every file of the plugin as it will be packed: sorted by path, text with LF line ends, nothing the editor or the system left behind. */
export function readPluginSource(dir = pluginSource()): PackageFile[] {
  const files: PackageFile[] = [];
  const walk = (rel: string) => {
    for (const entry of readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const p = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(p);
      else if (entry.isFile() && !JUNK.test(p)) {
        const bytes = readFileSync(path.join(dir, p));
        files.push({ path: p, bytes: TEXT.test(p) ? toLf(bytes) : bytes });
      }
    }
  };
  walk('');
  return files.sort(byPath);
}

/** The date in the change log's first heading when it is this version's ("## 1.3.0, 1 November 2026"), at midnight UTC. */
export function releaseDate(changelog: string, version: string): Date | undefined {
  const m = /^(\d+\.\d+\.\d+), (\d{1,2}) ([A-Z][a-z]+) (\d{4})$/.exec(/^## (.+?)\s*$/m.exec(changelog)?.[1] ?? '');
  const month = m ? MONTHS.indexOf(m[3]) : -1;
  if (!m || m[1] !== version || month < 0) return undefined;
  return new Date(Date.UTC(Number(m[4]), month, Number(m[2])));
}

function pngSize(bytes: Buffer): { width: number; height: number } | undefined {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(signature) || bytes.toString('latin1', 12, 16) !== 'IHDR') return undefined;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** What one Studio puts in the manifest's blanks: its host, the ID of its sign-in's registration in the Developer Portal, and who publishes it. */
export type PluginDeployment = {
  host: string; referenceId: string;
  /** The app's ID (default: one made from the host) and the publisher's name and pages (defaults: this project's). */
  id?: string; organisation?: string; websiteUrl?: string; privacyUrl?: string; termsUrl?: string;
};

/** The plugin's app ID for one Studio: the same each time for the same host, and never another Studio's. */
export function pluginIdFor(host: string): string {
  const h = createHash('sha256').update(`reimagination-studio plugin ${host.trim().toLowerCase()}`).digest('hex');
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const BLANK = /\{\{([A-Z_]+)\}\}/g;

/** The plugin's files with the manifest's blanks filled for one Studio. A package without blanks comes back as it is. */
export function forStudio(files: PackageFile[], d: PluginDeployment): PackageFile[] {
  const host = d.host.trim().toLowerCase();
  if (!HOST.test(host) || host.startsWith('*')) throw new Error(`${d.host || 'Nothing'} is not a host name, such as studio.contoso.com.`);
  const reference = d.referenceId.trim();
  if (!reference || reference.length > LIMIT.referenceId || PLACEHOLDER.test(reference)) throw new Error('The plugin needs the ID of the Studio\'s OAuth client registration in the Teams Developer Portal.');
  const page = (value: string | undefined, or: string) => (/^https:\/\/\S+$/i.test(value?.trim() ?? '') ? value!.trim() : or);
  const values: Record<string, string> = {
    STUDIO_HOST: host, REFERENCE_ID: reference, PLUGIN_ID: d.id?.trim() || pluginIdFor(host),
    ORGANISATION: (d.organisation?.trim() || 'Reimagination Studio').slice(0, LIMIT.developer),
    WEBSITE_URL: page(d.websiteUrl, PROJECT_URL), PRIVACY_URL: page(d.privacyUrl, projectDoc('docs/security.md')), TERMS_URL: page(d.termsUrl, projectDoc('LICENSE')),
  };
  return files.map((f) => (f.path !== 'manifest.json' ? f : {
    path: f.path,
    bytes: Buffer.from(f.bytes.toString('utf8').replace(BLANK, (blank, name: string) => (name in values ? JSON.stringify(values[name]).slice(1, -1) : blank)), 'utf8'),
  }));
}

/** The rules the package is refused for at upload, and the release rules: the README and the change log say the version the manifest says. */
export function checkPlugin(files: PackageFile[]): PackageCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const index = new Map(files.map((f) => [f.path, f]));
  const text = (p: string) => index.get(p)?.bytes.toString('utf8');

  const raw = text('manifest.json');
  if (raw === undefined) return { errors: ['There is no manifest.json.'], warnings };
  let manifest: PluginManifest;
  try { manifest = JSON.parse(raw) as PluginManifest; } catch (error) { return { errors: [`manifest.json is not valid JSON: ${(error as Error).message}`], warnings }; }

  // The app package.
  for (const key of ['$schema', 'manifestVersion', 'version', 'id', 'developer', 'name', 'description', 'icons', 'accentColor'] as const) {
    if (manifest[key] === undefined) errors.push(`manifest.json has no ${key}.`);
  }
  const version = manifest.version ?? '';
  if (manifest.version !== undefined && !VERSION.test(version)) errors.push(`The version ${version} is not three numbers, such as 1.3.0.`);
  if (manifest.id !== undefined && !GUID.test(manifest.id)) errors.push(`The manifest id ${manifest.id} is not a GUID.`);
  if (manifest.accentColor !== undefined && !/^#[0-9a-f]{6}$/i.test(manifest.accentColor)) errors.push(`The accent colour ${manifest.accentColor} is not #RRGGBB.`);
  const fits = (value: string | undefined, max: number, what: string) => {
    if (!value?.trim()) errors.push(`${what} is empty.`);
    else if (value.length > max) errors.push(`${what} is ${value.length} characters; the manifest allows ${max}.`);
  };
  fits(manifest.name?.short, LIMIT.nameShort, 'name.short');
  fits(manifest.name?.full, LIMIT.nameFull, 'name.full');
  fits(manifest.description?.short, LIMIT.descriptionShort, 'description.short');
  fits(manifest.description?.full, LIMIT.descriptionFull, 'description.full');
  for (const [icon, size] of [['color', 192], ['outline', 32]] as const) {
    const at = manifest.icons?.[icon];
    const file = at ? index.get(at) : undefined;
    const dims = file ? pngSize(file.bytes) : undefined;
    if (!file) errors.push(`The ${icon} icon${at ? ` ${at}` : ''} is not in the package.`);
    else if (!dims) errors.push(`The ${icon} icon ${at} is not a PNG.`);
    else if (dims.width !== size || dims.height !== size) errors.push(`The ${icon} icon is ${dims.width}x${dims.height} pixels; it must be ${size}x${size}.`);
  }

  // Skills: a folder skills/<name> whose SKILL.md is named <name>, within Cowork's companion limits.
  const skills = manifest.agentSkills ?? [];
  if (skills.length > LIMIT.skills) errors.push(`There are ${skills.length} skills; Cowork allows ${LIMIT.skills}.`);
  const folders: string[] = [];
  for (const skill of skills) {
    const folder = (skill.folder ?? '').replace(/^\.\//, '').replace(/\/+$/, '');
    if (!/^skills\/[^/]+$/.test(folder)) { errors.push(`The skill folder ${skill.folder ?? '(none)'} is not skills/<name>.`); continue; }
    if (folders.includes(folder)) { errors.push(`The skill folder ${folder} is listed twice.`); continue; }
    folders.push(folder);
    const name = folder.slice('skills/'.length);
    const skillMd = index.get(`${folder}/SKILL.md`);
    if (!skillMd) { errors.push(`${folder} has no SKILL.md.`); continue; }
    const source = skillMd.bytes.toString('utf8');
    if (source.length > SKILL_MD_LIMIT) errors.push(`${folder}/SKILL.md is ${source.length} characters; Cowork allows ${SKILL_MD_LIMIT}.`);
    const { data } = frontMatter(source);
    if (!data) errors.push(`${folder}/SKILL.md has no readable front matter.`);
    else {
      const named = typeof data.name === 'string' ? data.name.trim() : '';
      const description = typeof data.description === 'string' ? data.description.trim() : '';
      if (named !== name) errors.push(`The skill in ${folder} is named ${named || 'nothing'}; Cowork needs the folder's name, ${name}.`);
      if (!KEBAB.test(name) || name.length > 64) errors.push(`The skill name ${name} is not lower-case words joined by hyphens, at most 64 characters.`);
      if (!description) errors.push(`The skill ${name} has no description.`);
      else if (description.length > LIMIT.skillDescription) errors.push(`The description of ${name} is ${description.length} characters; Cowork allows ${LIMIT.skillDescription}.`);
    }
    const companions = files.filter((f) => f.path.startsWith(`${folder}/`) && f !== skillMd);
    if (companions.length > LIMIT.companions) errors.push(`${name} has ${companions.length} companion files; Cowork allows ${LIMIT.companions}.`);
    const total = companions.reduce((sum, f) => sum + f.bytes.length, 0);
    if (total > LIMIT.skillBytes) errors.push(`The companion files of ${name} come to ${sizeText(total)}; Cowork allows 10 MB.`);
    for (const f of companions) {
      if (f.bytes.length > LIMIT.companionBytes) errors.push(`${f.path} is ${sizeText(f.bytes.length)}; Cowork allows 5 MB a file.`);
      if (REFUSED.test(f.path)) errors.push(`${f.path}: Cowork refuses audio, video, archive and program files in a skill. Store the content as text, as the video skill does with base64 JSON.`);
    }
  }

  // Connectors: remote MCP servers, signed in through a registration in the Teams Developer Portal.
  const connectors = manifest.agentConnectors ?? [];
  if (connectors.length > LIMIT.connectors) errors.push(`There are ${connectors.length} connectors; Cowork allows ${LIMIT.connectors}.`);
  const ids = new Set<string>();
  const toolFiles = new Set<string>();
  for (const c of connectors) {
    const id = c.id ?? '';
    if (!id || id.length > LIMIT.connectorId) errors.push(`A connector id must be 1 to ${LIMIT.connectorId} characters (${id || 'none'}).`);
    else if (ids.has(id)) errors.push(`The connector id ${id} is used twice.`);
    ids.add(id);
    if (!c.displayName?.trim() || c.displayName.length > LIMIT.connectorName) errors.push(`Connector ${id} needs a display name of 1 to ${LIMIT.connectorName} characters.`);
    if ((c.description ?? '').length > LIMIT.connectorDescription) errors.push(`The description of connector ${id} is longer than ${LIMIT.connectorDescription} characters.`);
    const remote = c.toolSource?.remoteMcpServer;
    if (!remote || Object.keys(c.toolSource ?? {}).length !== 1) { errors.push(`Connector ${id} needs exactly one tool source, a remote MCP server.`); continue; }
    for (const key of Object.keys(remote)) if (!REMOTE_KEYS.includes(key)) errors.push(`Connector ${id} has a setting the manifest does not allow: ${key}.`);
    const url = remote.mcpServerUrl ?? '';
    let address: URL | undefined;
    try { address = new URL(url); } catch { /* reported below */ }
    if (!address || address.protocol !== 'https:' || url.length > LIMIT.url) errors.push(`Connector ${id} needs an https address of at most ${LIMIT.url} characters (${url || 'none'}).`);
    else if (id === STUDIO_CONNECTOR && address.pathname !== '/api/mcp') errors.push(`Connector ${id} must point to the studio's endpoint, /api/mcp, not ${address.pathname}.`);
    // The Cowork scenarios app plays its films' sound tracks and fonts from the Studio; Cowork lets an app's frame load only from the package's validDomains.
    else if (id === STUDIO_CONNECTOR && !(manifest.validDomains ?? []).some((d) => d.toLowerCase() === address!.host.toLowerCase())) {
      errors.push(`validDomains must list the studio's host, ${address.host}: the Cowork scenarios app loads its movies' media from it.`);
    }
    const auth = remote.authorization;
    if (!auth?.type || !AUTH_TYPES.includes(auth.type)) errors.push(`Connector ${id} needs an authorization type, one of ${AUTH_TYPES.join(', ')}.`);
    else if (auth.type !== 'None') {
      const reference = auth.referenceId?.trim() ?? '';
      if (!reference) errors.push(`Connector ${id} uses ${auth.type}, so it needs the referenceId of its registration in the Teams Developer Portal.`);
      else if (reference.length > LIMIT.referenceId) errors.push(`The referenceId of connector ${id} is longer than ${LIMIT.referenceId} characters.`);
      else if (PLACEHOLDER.test(reference)) errors.push(`Connector ${id} still has a placeholder referenceId (${reference}).`);
    }
    for (const key of Object.keys(auth ?? {})) if (key !== 'type' && key !== 'referenceId') errors.push(`The authorization of connector ${id} has a setting the manifest does not allow: ${key}.`);
    if (remote.mcpToolDescription) {
      const file = remote.mcpToolDescription.file?.replace(/^\.\//, '') ?? '';
      if (!file) errors.push(`Connector ${id} names no tool description file.`);
      else if (!index.has(file)) errors.push(`Connector ${id} names the tool description file ${file}, which is not in the package.`);
      else {
        toolFiles.add(file);
        try {
          const tools = (JSON.parse(text(file)!) as { tools?: unknown }).tools;
          if (!Array.isArray(tools) || !tools.length) errors.push(`${file} has no tools.`);
        } catch { errors.push(`${file} is not valid JSON.`); }
      }
    }
  }

  const domains = manifest.validDomains ?? [];
  if (!Array.isArray(domains) || domains.length > LIMIT.validDomains) errors.push(`validDomains lists ${Array.isArray(domains) ? domains.length : 'no'} hosts; the manifest allows ${LIMIT.validDomains}.`);
  else for (const d of domains) if (typeof d !== 'string' || !HOST.test(d)) errors.push(`validDomains entry ${String(d)} is not a host name (no https://, no path).`);

  // Everything that ships has a use.
  const icons = new Set([manifest.icons?.color, manifest.icons?.outline]);
  for (const f of files) {
    if (ROOT_FILES.has(f.path) || icons.has(f.path) || toolFiles.has(f.path) || folders.some((folder) => f.path.startsWith(`${folder}/`))) continue;
    warnings.push(`${f.path} ships in the package, but the manifest does not use it.`);
  }

  // The release notes say the version the manifest says.
  const readmeVersion = /^Version (\d+\.\d+\.\d+)\b/m.exec(text('README.md') ?? '')?.[1];
  if (readmeVersion !== version) errors.push(`README.md says version ${readmeVersion ?? '(none)'}; the manifest says ${version || '(none)'}.`);
  if (!releaseDate(text('CHANGELOG.md') ?? '', version)) errors.push(`CHANGELOG.md must start with an entry for this version: "## ${version || 'x.y.z'}, <day> <Month> <year>".`);

  const blanks = [...new Set(raw.match(BLANK) ?? [])];
  if (blanks.length) errors.push(`manifest.json still has blanks to fill for a Studio: ${blanks.join(', ')}.`);
  return { errors, warnings, manifest };
}

/** The zip: files in path order, no folder entries, every entry dated `date`. The same files and date always give the same bytes. */
export async function packPlugin(files: PackageFile[], date: Date): Promise<Buffer> {
  const zip = new JSZip();
  for (const f of [...files].sort(byPath)) zip.file(f.path, f.bytes, { date, createFolders: false });
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 }, platform: 'DOS' });
}

/** The files of a built zip, for comparing one release with another. */
export async function unpackPlugin(bytes: Buffer): Promise<PackageFile[]> {
  const zip = await JSZip.loadAsync(bytes);
  const entries = Object.values(zip.files).filter((e) => !e.dir);
  return (await Promise.all(entries.map(async (e) => ({ path: e.name, bytes: await e.async('nodebuffer') })))).sort(byPath);
}
