import { readFileSync } from 'node:fs';
import { NotFound } from '../data';
import { isDeployed, repoPath } from '../env';
import { COMPANION_LIMIT, frontMatter, SKILL_MD_LIMIT } from '../forge/check';
import type { Locale } from '../i18n/locales';
import type { User } from '../identity/session';
import { buildStatus } from '../links';
import { readDemoServer } from '../mcp/servers';
import type { ConnectorAuthType, ServerRef, SkillRef, Workshop } from '../model';
import { TERMS } from '../terms';
import { contactDetails, hasEmail, hasPhone, withoutGuids, withoutUrls } from './contacts';
import {
  assemblePlugin, connectorAuth, coworkSkills, distinctSkills, fileSlug, PLUGIN_CONNECTOR_LIMIT, PLUGIN_SKILL_LIMIT, pluginId, recordPlugin, serversUsed, skillName, zipFiles,
  type PackSkill, type PluginFile, type PluginIdentity, type PluginManifest,
} from './plugin';

/** Who a scenario plugin is for: an organisation (no eval cases, install notes added, scanned for internal identifiers) or internal use. */
export type Audience = 'customer' | 'internal';
/** What the caller got wrong (a version that is not x.y.z, a task finder that cannot ship), as opposed to a fault in the Studio. */
export class PluginInputError extends Error {}
/** The internal identifiers a package to share must never carry. */
export type Identifiers = { tpid?: number; msxAccountId?: string; opportunityNumbers?: string[]; engagementHubId?: string };
/** A plugin checked against the Cowork upload rules: whether it passed, whether a package to share is clean, its errors and warnings. */
export type PluginValidation = { passed: boolean; customer_safe?: boolean; errors: string[]; warnings: string[] };
/** What a scenario plugin is built from: the workshop and its skills, the version, audience and build tag, and what to include. */
export type ScenarioPluginInput = {
  user: User;
  workshop: Workshop;
  skills: PackSkill[];
  /** Semantic version written to the manifest. */
  version: string;
  audience: Audience;
  includeConnectors: boolean;
  includeTaskFinder: boolean;
  /** SKILL.md text from the caller. The bundled default is used when includeTaskFinder is true and this is omitted. */
  taskFinder?: string;
  /** RS-XXXXXX, already chosen by the caller. */
  buildTag: string;
  /** For the customer-safety scan, and for rs-build.json in internal packages. */
  identifiers?: Identifiers;
  /** The plugin's name; defaults to the organisation and the process. */
  displayName?: string;
  locale?: Locale;
};
/** A built scenario plugin: the zip and its file name, the validation report, and the connectors it carries. */
export type ScenarioPlugin = {
  zip: Buffer;
  fileName: string;
  validation: PluginValidation;
  /** server_ref_id is the workshop's ServerRef id, so a build tag can be linked to the hosted servers it uses. */
  connectors: { id: string; url: string; authorization: ConnectorAuthType; reference_id?: string; expires_at?: string; server_ref_id: string }[];
};

const MB = 1024 * 1024;
const DAY = 86_400_000;
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const VERSION = /^\d+\.\d+\.\d+$/;
const BUILD_TAG = /^RS-[A-Z0-9]{6}$/;
const FINDER_BYTES = 64 * 1024;
const TEXT_FILE = /\.(md|markdown|txt|csv|tsv|json|ya?ml|py|m?js|html?|xml|svg)$/i;

export { contactDetails, withoutPhones } from './contacts';
const withoutNoise = (text: string) => withoutGuids(withoutUrls(text));

const OPPORTUNITY = /\b7-[A-Z0-9]{10}\b/;
/** What the scan of a file to share names each internal identifier and contact detail it finds. */
export const FOUND = {
  opportunity: TERMS.anOpportunityNumber,
  tpid: `the ${TERMS.accountNumber}`,
  account: `the ${TERMS.crmLabel} account ID`,
  hub: TERMS.engagementHub,
  email: 'an email address',
  phone: 'a telephone number',
};
const FINDINGS: string[] = Object.values(FOUND);

/** What in the text must not reach an organisation, in words: opportunity numbers, the identifiers given, email addresses and telephone numbers. */
export function scanInternalIdentifiers(text: string, ids: Identifiers = {}): string[] {
  const found: string[] = [];
  const lower = text.toLowerCase();
  const mentions = (value?: string) => Boolean(value?.trim()) && lower.includes(value!.trim().toLowerCase());
  if (OPPORTUNITY.test(text) || (ids.opportunityNumbers ?? []).some((n) => mentions(n))) found.push(FOUND.opportunity);
  if (ids.tpid !== undefined && Number.isSafeInteger(ids.tpid) && ids.tpid > 0 && new RegExp(`\\b${ids.tpid}\\b`).test(text)) found.push(FOUND.tpid);
  if (mentions(ids.msxAccountId)) found.push(FOUND.account);
  if (mentions(ids.engagementHubId)) found.push(FOUND.hub);
  const outside = withoutUrls(text);
  if (hasEmail(outside)) found.push(FOUND.email);
  if (hasPhone(withoutGuids(outside))) found.push(FOUND.phone);
  return found;
}

/** The Studio's own task finder skill, the self-serve form of the workshop questions. */
export function defaultTaskFinder(): string {
  try {
    return readFileSync(repoPath('config', 'mcp', 'cowork-task-finder.SKILL.md'), 'utf8');
  } catch {
    throw new Error('The Studio\'s default task finder is missing (config/mcp/cowork-task-finder.SKILL.md).');
  }
}

/** A task finder from the caller, refused unless it can ship as a skill of its own. */
function taskFinderSkill(supplied: string): PackSkill {
  const text = supplied.replace(/^\uFEFF/, '');
  if (Buffer.byteLength(text, 'utf8') > FINDER_BYTES) throw new PluginInputError('The task finder is larger than 64 KB.');
  const { data, body } = frontMatter(text);
  const name = typeof data?.name === 'string' ? data.name.trim() : '';
  if (!name) throw new PluginInputError('The task finder needs front matter that names the skill, for example name: cowork-task-finder.');
  if (!KEBAB.test(name) || name.length > 64) throw new PluginInputError(`The task finder name ${name} must use lower-case letters, digits and single hyphens.`);
  const contact = contactDetails(withoutNoise(text));
  if (contact) throw new PluginInputError(`The task finder was refused. ${contact}`);
  const ref: SkillRef = { id: `task-finder-${name}`, name, title: body.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? name, target: 'cowork', version: 1, updatedAt: new Date().toISOString() };
  return { ref, files: [{ path: 'SKILL.md', body: text }] };
}

/** The task finder to add, if any. A skill of the same name already in the plugin is kept, and the finder is not added twice. */
function chooseTaskFinder(input: ScenarioPluginInput, forged: PackSkill[], notes: string[]): PackSkill | undefined {
  const text = input.taskFinder ?? (input.includeTaskFinder ? defaultTaskFinder() : undefined);
  if (text === undefined) return undefined;
  const finder = taskFinderSkill(text);
  if (forged.some((s) => skillName(s) === finder.ref.name)) {
    notes.push(`The task finder was not added because the plugin already has a skill named ${finder.ref.name}.`);
    return undefined;
  }
  return finder;
}

type Hosting = { running: boolean; expiresAt?: string };

/** Whether a demo server is up now. A connected server (no demo token) is not ours to check. */
async function hostingOf(server: ServerRef): Promise<Hosting | undefined> {
  if (server.kind !== 'demo' || !server.token) return undefined;
  const record = await readDemoServer(server.token);
  const running = record !== null && !record.revoked && Date.parse(record.expiresAt) > Date.now();
  return { running, expiresAt: record?.expiresAt ?? server.expiresAt };
}

const isHttps = (url: string) => {
  try { return new URL(url).protocol === 'https:'; } catch { return false; }
};
/** Plain http to this machine: only a development Studio serves it, and Cowork refuses it, but a local run can still be checked end to end. */
const isLocalHttp = (url: string) => {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  } catch { return false; }
};
const sizeOf = (f: PluginFile) => (typeof f.body === 'string' ? Buffer.byteLength(f.body, 'utf8') : f.body.length);
const textOf = (f: PluginFile) => (typeof f.body === 'string' ? f.body : f.body.toString('utf8'));

type Review = { files: PluginFile[]; manifest: PluginManifest; audience: Audience; identifiers: Identifiers; notes: string[]; servers: ServerRef[]; hosting: (Hosting | undefined)[] };

/** Apply the connector's upload and hosting checks before the web route allocates a new version. */
export async function checkWebSelection(workshop: Workshop, chosen: PackSkill[]): Promise<PluginValidation> {
  const skills = distinctSkills(coworkSkills(chosen));
  const servers = serversUsed(workshop, skills);
  const bundle = assemblePlugin({ workshop, skills, servers, name: workshop.name, id: workshop.id, version: '1.0.0' });
  const hosting = await Promise.all(servers.map(hostingOf));
  const report = validate({ ...bundle, audience: 'internal', identifiers: {}, notes: [], servers, hosting });
  if (!skills.length || skills.length !== chosen.length) report.errors.push('Choose distinct Cowork skills or Autopilot routines for this plugin.');
  report.errors.push(...selectionIssues(workshop, skills));
  report.passed = !report.errors.length;
  return report;
}

export function selectionIssues(workshop: Workshop, skills: PackSkill[]) {
  const status = buildStatus({ suggestions: workshop.suggestions, skills: skills.map((s) => s.ref) });
  return [
    ...status.errors.map((s) => `Resolve package errors in ${s.name} before export.`),
    ...status.changed.map((s) => `Rebuild ${s.name} for its selected destination before export.`),
  ];
}

/** The Cowork upload rules, the demo servers' state, and for a package to share the scan for internal content. */
function validate(review: Review): PluginValidation {
  const { files, manifest } = review;
  const errors: string[] = [];
  const warnings = [...review.notes];

  const folders = manifest.agentSkills.map((s) => s.folder.replace(/^\.\/skills\//, ''));
  if (folders.length > PLUGIN_SKILL_LIMIT) errors.push(`More than ${PLUGIN_SKILL_LIMIT} skills (${folders.length}): Cowork allows ${PLUGIN_SKILL_LIMIT}.`);
  for (const folder of folders) {
    const own = files.filter((f) => f.path.startsWith(`skills/${folder}/`));
    const skillMd = own.find((f) => f.path === `skills/${folder}/SKILL.md`);
    if (!KEBAB.test(folder)) errors.push(`Skill folder ${folder} is not kebab-case.`);
    if (!skillMd) errors.push(`Skill ${folder} has no SKILL.md.`);
    else {
      const source = textOf(skillMd);
      const { data } = frontMatter(source);
      const name = typeof data?.name === 'string' ? data.name.trim() : '';
      const description = typeof data?.description === 'string' ? data.description.trim() : '';
      if (source.length > SKILL_MD_LIMIT) errors.push(`The SKILL.md of ${folder} is ${source.length.toLocaleString('en-GB')} characters; Cowork allows ${SKILL_MD_LIMIT.toLocaleString('en-GB')}.`);
      if (!data) errors.push(`The SKILL.md of ${folder} has no readable front matter.`);
      else {
        if (!name) errors.push(`The SKILL.md of ${folder} has no name in its front matter.`);
        else {
          if (!KEBAB.test(name) || name.length > 64) errors.push(`Skill name ${name} is not kebab-case.`);
          if (name !== folder) errors.push(`Skill folder ${folder} does not match the name ${name} in its SKILL.md.`);
        }
        if (!description) errors.push(`Skill ${folder} has no description.`);
        else if (description.length > 1024) errors.push(`The description of skill ${folder} is longer than 1,024 characters (${description.length}).`);
      }
    }
    const companions = own.length - (skillMd ? 1 : 0);
    if (companions > COMPANION_LIMIT) errors.push(`Skill ${folder} has ${companions} companion files; Cowork allows ${COMPANION_LIMIT}.`);
    if (own.reduce((sum, f) => sum + sizeOf(f), 0) > 10 * MB) errors.push(`Skill ${folder} is larger than 10 MB.`);
  }
  for (const f of files) if (sizeOf(f) > 5 * MB) errors.push(`${f.path} is larger than 5 MB.`);

  const connectors = manifest.agentConnectors ?? [];
  if (connectors.length > PLUGIN_CONNECTOR_LIMIT) errors.push(`More than ${PLUGIN_CONNECTOR_LIMIT} connectors (${connectors.length}): Cowork allows ${PLUGIN_CONNECTOR_LIMIT}.`);
  for (const c of connectors) {
    const remote = c.toolSource.remoteMcpServer;
    if (!KEBAB.test(c.id)) errors.push(`Connector ${c.id} has an id that is not kebab-case.`);
    if (!isHttps(remote.mcpServerUrl)) {
      if (!isDeployed() && isLocalHttp(remote.mcpServerUrl)) warnings.push(`Connector ${c.id} uses a local http address. Cowork needs https, so this package is for local testing only.`);
      else errors.push(`Connector ${c.id} does not use an https address.`);
    }
    const auth = remote.authorization;
    if (auth.type !== 'None' && !auth.referenceId) errors.push(`Connector ${c.id} signs in with ${auth.type} but has no reference ID.`);
    else if (auth.type !== 'None') warnings.push(`Connector ${c.id} signs in with ${auth.type} (reference ID ${auth.referenceId}): that registration must exist in the tenant where the plugin is installed.`);
    if (c.description.length > 250) errors.push(`The description of connector ${c.id} is longer than 250 characters.`);
  }
  review.servers.forEach((server, n) => {
    const hosting = review.hosting[n];
    if (!hosting) return;
    if (!hosting.running) errors.push(`Connector ${server.name} points to a demo server that is not running.`);
    else if (hosting.expiresAt && Date.parse(hosting.expiresAt) - Date.now() < 14 * DAY) warnings.push(`Demo server ${server.name} expires within 14 days.`);
  });
  if (!connectors.length) warnings.push('No connectors: the skills work from files.');

  let customerSafe: boolean | undefined;
  if (review.audience === 'customer') {
    const found = new Set<string>();
    // File names are visible to the organisation too, so every path is scanned, and the text of every text file.
    for (const f of files) {
      for (const finding of scanInternalIdentifiers(f.path, review.identifiers)) found.add(finding);
      if (TEXT_FILE.test(f.path)) for (const finding of scanInternalIdentifiers(textOf(f), review.identifiers)) found.add(finding);
    }
    const findings = FINDINGS.filter((finding) => found.has(finding));
    for (const finding of findings) errors.push(`The package to share contains ${finding}.`);
    customerSafe = findings.length === 0;
  }
  return { passed: errors.length === 0, ...(customerSafe === undefined ? {} : { customer_safe: customerSafe }), errors, warnings };
}

const plural = (n: number, singular: string, many: string) => (n === 1 ? singular : many);

/** Notes for the organisation's Microsoft 365 administrator. */
function installNotes(name: string, buildTag: string, version: string, servers: ServerRef[]): string {
  const demo = servers.filter((s) => s.kind === 'demo' && s.token).length;
  const other = servers.length - demo;
  const uses = [
    demo ? `It calls ${demo} demonstration ${plural(demo, 'server', 'servers')} on the Reimagination Studio that made this plugin. ${plural(demo, 'The server holds', 'The servers hold')} synthetic data only and ${plural(demo, 'stops', 'stop')} when the trial period ends.` : '',
    other ? `It ${demo ? 'also ' : ''}calls ${other} ${demo ? 'other ' : ''}MCP ${plural(other, 'server that is not a demonstration server', 'servers that are not demonstration servers')}.` : '',
  ].filter(Boolean);
  // A connector that signs in names its registration; the registration (and its secret) must exist in the tenant before people use it.
  const signIn = servers.map((s) => ({ s, a: connectorAuth(s) })).filter((x) => x.a.type !== 'None')
    .map((x) => `- ${x.s.name}: ${x.a.type}, reference ID \`${x.a.referenceId}\`.`);
  return [
    `# ${name}: Copilot Cowork scenario plugin`,
    '',
    `Build ${buildTag}, version ${version}. This package holds demonstration data only.`,
    '',
    '## For your Microsoft 365 administrator',
    '',
    '1. In Copilot Cowork, choose Customize, then Plugins, then Upload, and upload this zip file as it is.',
    '2. Choose who can use the plugin.',
    '3. Remove the plugin when the trial ends.',
    '',
    '## What it calls',
    '',
    ...(uses.length ? uses : ['It works from files only and calls no external service.']),
    '',
    ...(signIn.length ? [
      '## Sign-in for its connectors',
      '',
      'These connectors sign in through a registration in your tenant. Register each one (the Teams Developer Portal for OAuth or an API key) under the reference ID shown before people use the plugin; the plugin itself holds no secret.',
      '',
      ...signIn,
      '',
    ] : []),
  ].join('\n');
}

/** The build record. A package to share carries only the tag, the version, the synthetic-data statement and the date. */
function buildRecord(input: ScenarioPluginInput) {
  const ids = input.identifiers ?? {};
  return {
    build_tag: input.buildTag,
    version: input.version,
    synthetic_data: true,
    created_at: new Date().toISOString(),
    ...(input.audience === 'internal' ? {
      workshop_id: input.workshop.id,
      ...(ids.tpid !== undefined ? { tpid: ids.tpid } : {}),
      ...(ids.opportunityNumbers?.length ? { msx_opportunity_numbers: ids.opportunityNumbers } : {}),
    } : {}),
  };
}

/** Records the version and name on the workshop. A package to share can come from a workshop that is not stored (a library entry): then there is nothing to record. */
async function recordIdentity(input: ScenarioPluginInput, name: string | undefined): Promise<PluginIdentity> {
  const { user, workshop } = input;
  try {
    return await recordPlugin(user, workshop.id, (current) => ({ version: input.version, name: name || current?.name }));
  } catch (error) {
    if (input.audience === 'customer' && error instanceof NotFound) return { id: workshop.plugin?.id ?? pluginId(user.partition, workshop.id), version: input.version, name };
    throw error;
  }
}

/**
 * A scenario plugin for an organisation or for internal use: the workshop's forged skills and demo connectors, a build record
 * with the build tag, the optional task finder, and a validation report against the Cowork upload rules. An organisation
 * package is also scanned for internal identifiers. A package that fails validation is still returned, with its report.
 */
export async function buildScenarioPlugin(input: ScenarioPluginInput): Promise<ScenarioPlugin> {
  const { workshop, audience, version, buildTag } = input;
  if (!input.skills.length) throw new PluginInputError('Create at least one skill first.');
  if (!VERSION.test(version)) throw new PluginInputError('The version must be three numbers separated by dots, for example 1.0.0.');
  if (!BUILD_TAG.test(buildTag)) throw new PluginInputError('The build tag must look like RS-ABC234.');
  const customer = audience === 'customer';
  const notes: string[] = [];
  const forged = distinctSkills(coworkSkills(input.skills));
  if (!forged.length) throw new PluginInputError('Create at least one Cowork skill first: skills for Word, Excel or PowerPoint ship on their own.');
  const finder = chooseTaskFinder(input, forged, notes);
  const skills = finder ? [...forged, finder] : forged;
  const given = input.displayName?.trim();
  const name = given || `${workshop.context.customer} ${workshop.context.process}`;
  const plugin = await recordIdentity(input, given);
  const servers = input.includeConnectors ? serversUsed(workshop, skills, !customer) : [];
  const hosting = await Promise.all(servers.map(hostingOf));
  const { files, manifest } = assemblePlugin({ workshop, skills, servers, id: plugin.id, version, name, locale: input.locale, dev: !customer });
  files.push({ path: 'rs-build.json', body: JSON.stringify(buildRecord(input), null, 2) });
  if (customer) files.push({ path: 'README-INSTALL.md', body: installNotes(name, buildTag, version, servers) });
  const validation = validate({ files, manifest, audience, identifiers: input.identifiers ?? {}, notes, servers, hosting });
  if (customer) {
    validation.errors.push(...selectionIssues(workshop, forged));
    validation.passed = !validation.errors.length;
  }
  return {
    zip: await zipFiles(files),
    fileName: `${fileSlug(name) || 'plugin'}-${version} (${buildTag}).zip`,
    validation,
    connectors: (manifest.agentConnectors ?? []).map((c, n) => ({
      id: c.id,
      url: c.toolSource.remoteMcpServer.mcpServerUrl,
      authorization: c.toolSource.remoteMcpServer.authorization.type,
      ...(c.toolSource.remoteMcpServer.authorization.referenceId ? { reference_id: c.toolSource.remoteMcpServer.authorization.referenceId } : {}),
      ...(hosting[n]?.expiresAt ? { expires_at: hosting[n]!.expiresAt } : {}),
      server_ref_id: servers[n].id,
    })),
  };
}
