import { createCustomer, createProcess, createWorkshop, getWorkshop, keys, NotFound, now, readTree, remove, updateWorkshop } from './data';
import { deckBasis } from './deck/basis';
import { publicOrigin } from './env';
import { pluginId } from './export/plugin';
import type { User } from './identity/session';
import { DEMO_DAYS, demoUrl, newToken, readDemoServer, revokeDemoServer, saveDemoServer } from './mcp/servers';
import type { ServerRef, Workshop } from './model';
import { store } from './store';

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
const typeOf = (key: string) => (key.endsWith('.json') ? 'application/json' : key.endsWith('.txt') ? 'text/plain; charset=utf-8' : 'application/octet-stream');
/** What makes a workshop itself rather than its content: the copy gets its own. */
const OWN = ['id', 'customerId', 'processId', 'name', 'createdAt', 'updatedAt', 'context', 'sample', 'plugin', 'deck', 'servers', 'rehearsal'] as const;

/** The copy made: its ID and name, the organisation and process it went under, and whether it went outside the sample (a sample's copy). */
export type Duplicated = { id: string; name: string; customerId: string; processId: string; outsideSample: boolean };

/**
 * A copy of a workshop to change freely while the original stays exactly as it was. Evidence, analysis, case,
 * diagrams, suggestions and every skill version are copied; each demo server gets its own token with the same tools,
 * data and views, and the plugin its own identity, so nothing the copy does reaches the original. A copy of a sample
 * workshop goes beside the sample, under an organisation and process of the same names, because the sample is replaced
 * when it updates. Anything made is removed again if a step fails.
 */
export async function duplicateWorkshop(user: User, id: string, name: string): Promise<Duplicated> {
  const source = await getWorkshop(user, id);
  const tree = await readTree(user);
  const process = tree.processes.find((p) => p.id === source.processId);
  const customer = tree.customers.find((c) => c.id === process?.customerId);
  if (!process || !customer) throw new NotFound('Workshop not found.');
  let target = process;
  if (customer.sample) {
    const own = tree.customers.find((c) => !c.sample && same(c.name, customer.name)) ?? await createCustomer(user, customer.name);
    target = tree.processes.find((p) => p.customerId === own.id && same(p.name, process.name)) ?? await createProcess(user, own.id, process.name);
  }
  const taken = new Set(tree.workshops.filter((w) => w.processId === target.id).map((w) => w.name.trim().toLowerCase()));
  const base = name.replace(/\s+/g, ' ').trim().slice(0, 110) || source.name;
  let unique = base;
  for (let k = 2; taken.has(unique.toLowerCase()); k++) unique = `${base} (${k})`;

  const copy = await createWorkshop(user, target.id, unique);
  const made: string[] = [];
  try {
    const from = keys.workshopDir(user, source.id), to = keys.workshopDir(user, copy.id);
    // Run records belong to the original's runs, so they stay behind.
    const files = (await store().list(from)).filter((key) => key !== keys.workshop(user, source.id) && !key.startsWith(`${from}jobs/`));
    for (let i = 0; i < files.length; i += 4) {
      await Promise.all(files.slice(i, i + 4).map(async (key) => {
        const bytes = await store().getBytes(key);
        if (bytes) await store().putBytes(`${to}${key.slice(from.length)}`, bytes, typeOf(key));
      }));
    }

    const at = now();
    const expiresAt = new Date(Date.now() + DEMO_DAYS * 86_400_000).toISOString();
    const servers: ServerRef[] = [];
    for (const s of source.servers) {
      if (s.kind !== 'demo') { servers.push(s); continue; }
      const demo = s.token ? await readDemoServer(s.token) : null;
      // A demo server that no longer exists stays listed, but never shares the original's token.
      if (!demo) { servers.push({ ...s, token: undefined }); continue; }
      const token = newToken();
      await saveDemoServer({ ...structuredClone(demo), token, partition: user.partition, workshopId: copy.id, createdAt: at, expiresAt, calls: 0 });
      made.push(token);
      servers.push({ ...s, token, url: demoUrl(token, publicOrigin()), createdAt: at, expiresAt });
    }

    await updateWorkshop(user, copy.id, (w) => {
      const content: Partial<Workshop> = structuredClone(source);
      for (const key of OWN) delete content[key];
      Object.assign(w, content, { servers });
      if (source.plugin?.name) w.plugin = { id: pluginId(user.partition, copy.id), version: '1.0.0', name: source.plugin.name };
      if (source.deck) {
        // A story that matched its workshop still matches the copy (only ids and tokens changed); a stale one stays stale.
        const fresh = source.deck.basis === deckBasis(source, source.deck.locale);
        w.deck = { ...structuredClone(source.deck), basis: fresh ? deckBasis(w, source.deck.locale) : source.deck.basis };
      }
    });
  } catch (error) {
    for (const token of made) await revokeDemoServer(token).catch(() => undefined);
    await remove(user, 'workshop', copy.id).catch(() => undefined);
    throw error;
  }
  return { id: copy.id, name: unique, customerId: target.customerId, processId: target.id, outsideSample: Boolean(customer.sample) };
}
