/**
 * Bring the Adventure Works sample up to date with the Studio as it is now: the worked workshops are given out from the current fixtures,
 * then each goes through what a person's workshop goes through (the demo pack of reimagination-studio-build-demo): the full analysis with
 * web research (summary, maps, diagnosis, case), the case check, a demo server for any system the plan adds and no connected server
 * covers, every skill forged again, and the demo designed with its slides, its film's media and the film for the deck. Then
 * export-sample.mts freezes them. A workshop whose system is live (Coupa, for the invoices) is connected to it first.
 *
 * Usage (from apps/studio; models run as the signed-in Copilot CLI user; the film needs Chromium, a full ffmpeg and Python with numpy):
 *   STUDIO_LOCAL=1 STUDIO_DATA_DIR=<an empty folder> STUDIO_FFMPEG_PATH=<ffmpeg> STUDIO_PYTHON=<python> npx tsx scripts/refresh-sample.mts [--only invoices]
 *   STUDIO_LOCAL=1 STUDIO_DATA_DIR=<the same folder> npx tsx scripts/export-sample.mts --from-refresh [--only invoices]
 * STUDIO_SAMPLE_MODELS chooses the models, as a person's Settings would, for example "analysis=gpt-6.1-sol,author=gpt-6.1-sol,reviewer=auto".
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { analyseWorkshop } from '../src/lib/analysis';
import { findCash } from '../src/lib/case/cash';
import { listModels } from '../src/lib/copilot/client';
import { getWorkshop, keys, readTree, updateWorkshop } from '../src/lib/data';
import { filmAvailable } from '../src/lib/film/render';
import { forgeSkill } from '../src/lib/forge';
import { githubToken } from '../src/lib/github';
import { forgedBySuggestion, serverByNeed } from '../src/lib/links';
import { buildDemoServer } from '../src/lib/mcp/build';
import { connectServers } from '../src/lib/mcp/connect';
import { revokeDemoServer } from '../src/lib/mcp/servers';
import { prepareDeck } from '../src/lib/production';
import { seedSample } from '../src/lib/sample';
import { getJson, putJson } from '../src/lib/store';
import { sampleUser, SAMPLE_FIXTURES } from './sample-helpers';

if (process.env.STUDIO_LOCAL !== '1' || !process.env.STUDIO_DATA_DIR) throw new Error('Run with STUDIO_LOCAL=1 and STUDIO_DATA_DIR set to a folder of its own.');
const film = filmAvailable();
if (!film.ok) throw new Error(`The movie cannot be made here: ${film.reason}`);

const user = sampleUser;
const stamp = () => new Date().toISOString().slice(11, 19);
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1]?.split(',') : undefined;
/** The live systems some workshops are connected to (STUDIO_SAMPLE_COUPA_URL: an MCP server that needs no sign-in). */
const LIVE: Partial<Record<string, { url: string; name: string; system: string }>> = {
  ...(process.env.STUDIO_SAMPLE_COUPA_URL ? { invoices: { url: process.env.STUDIO_SAMPLE_COUPA_URL, name: 'Coupa', system: 'Coupa' } } : {}),
};

// The sample is written in English (UK), as the evidence is; the models are the ones asked for, as a person's Settings would choose.
const settings = (await getJson<Record<string, unknown>>(keys.settings(user))) ?? {};
const models = Object.fromEntries((process.env.STUDIO_SAMPLE_MODELS ?? '').split(',').map((p) => p.split('=').map((s) => s.trim())).filter(([k, v]) => k && v));
await putJson(keys.settings(user), {
  ...settings, language: 'en-GB',
  ...(models.analysis ? { analysisModel: models.analysis } : {}), ...(models.author ? { authorModel: models.author } : {}),
  ...(models.reviewer ? { reviewerModel: models.reviewer === 'none' ? null : models.reviewer } : {}),
});
// A model the account is not offered would fall back to the default without a word: say so now instead.
const offered = new Set((await listModels(await githubToken(user))).map((m) => m.id));
const missing = [models.analysis, models.author, models.reviewer].filter((m) => m && !['auto', 'none'].includes(m) && !offered.has(m));
if (missing.length) throw new Error(`Not offered to this account: ${missing.join(', ')}. Offered: ${[...offered].join(', ')}`);
if (Object.keys(models).length) console.log(`${stamp()} models: ${JSON.stringify(models)}`);

console.log(`${stamp()} giving out the current sample`);
await seedSample(user);
const tree = await readTree(user);
const customer = tree.customers.find((c) => c.sample);
if (!customer) throw new Error('The sample was not given out.');
const workshops = Object.fromEntries(SAMPLE_FIXTURES.filter((f) => !only || only.includes(f.folder)).map((f) => {
  const ref = tree.workshops.find((w) => w.name === f.name && tree.processes.some((p) => p.id === w.processId && p.customerId === customer.id));
  if (!ref) throw new Error(`No sample workshop "${f.name}".`);
  return [f.folder, ref.id];
})) as Record<string, string>;

async function refresh(label: string, id: string): Promise<void> {
  const log = (m: string) => console.log(`${stamp()} [${label}] ${m}`);
  const live = LIVE[label];
  if (live && !(await getWorkshop(user, id)).servers.some((s) => s.kind === 'connected' && s.url === live.url)) {
    log(`connecting ${live.name} (${live.url})`);
    const [server] = await connectServers(user, id, { config: live.url });
    await updateWorkshop(user, id, (w) => { const s = w.servers.find((x) => x.id === server.id); if (s) { s.name = live.name; s.system = live.system; } });
    log(`${live.name}: ${server.toolNames.length} tools`);
  }
  log('analysing (full, with web research)');
  await analyseWorkshop(user, id, log, { web: true });
  log('checking the case (with the web)');
  const cash = await findCash(user, id, log, { web: true });
  log(`case checked: ${cash.note.replace(/\s+/g, ' ')}`);

  // A server built for a system the plan still names is kept, as the demo pack keeps it; a system the plan adds gets one.
  let w = await getWorkshop(user, id);
  const built = serverByNeed(w.toolNeeds, w.servers);
  for (const need of w.toolNeeds.filter((n) => !built.get(n.id))) {
    log(`building a demo server for ${need.system}`);
    await buildDemoServer(user, id, { needId: need.id }, log);
  }

  // Every planned skill forged with the forge as it is now (a skill already forged for it gets a new version), two at a time.
  w = await getWorkshop(user, id);
  const queue = [...w.suggestions];
  await Promise.all([0, 1].map(async () => {
    for (let s = queue.shift(); s; s = queue.shift()) {
      log(`forging ${s.name}`);
      await forgeSkill(user, id, { suggestionId: s.id }, log);
    }
  }));

  // What the new plan no longer names leaves the sample, before the demo is designed from it.
  w = await getWorkshop(user, id);
  const keepSkills = new Set([...forgedBySuggestion(w.suggestions, w.skills).values()].map((k) => k.id));
  const keepServers = new Set([...serverByNeed(w.toolNeeds, w.servers).values()].map((s) => s.id));
  const goneServers = w.servers.filter((s) => !keepServers.has(s.id));
  const goneSkills = w.skills.filter((k) => !keepSkills.has(k.id));
  if (goneSkills.length || goneServers.length) {
    log(`leaving out ${goneSkills.map((k) => k.name).concat(goneServers.map((s) => s.name)).join(', ')}`);
    await updateWorkshop(user, id, (x) => {
      x.skills = x.skills.filter((k) => keepSkills.has(k.id));
      x.servers = x.servers.filter((s) => keepServers.has(s.id));
    });
    for (const s of goneServers) if (s.token) await revokeDemoServer(s.token).catch(() => undefined);
  }

  // The demo: designed from the analysis, the slides' words, the film's media and the film for the deck.
  const made = await prepareDeck(user, id, { film: true, redesign: true, strictDesign: true }, { report: (p, step) => log(`${p}% ${step}`), say: log });
  log(`the movie: ${JSON.stringify(made.film)}`);
  if (made.film?.status !== 'made') throw new Error(`The movie was not made: ${JSON.stringify(made.film)}`);
}

const started = Date.now();
const results = await Promise.allSettled(Object.entries(workshops).map(([label, id]) => refresh(label, id)));
results.forEach((r, i) => { if (r.status === 'rejected') console.error(`${Object.keys(workshops)[i]} failed:`, (r.reason as Error)?.stack ?? r.reason); });
const record = path.join(process.env.STUDIO_DATA_DIR, 'sample-refresh.json');
writeFileSync(record, JSON.stringify({ at: new Date().toISOString(), workshops, failed: results.flatMap((r, i) => (r.status === 'rejected' ? [Object.keys(workshops)[i]] : [])) }, null, 1));
console.log(`${stamp()} done in ${Math.round((Date.now() - started) / 60000)} minutes; ${record}`);
process.exit(results.some((r) => r.status === 'rejected') ? 1 : 0);
