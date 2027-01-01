import { randomBytes } from 'node:crypto';
import { runsAs, type User } from './identity/session';
import type { Customer, Process, Settings, Tree, Workshop, WorkshopRef } from './model';
import { inOrder } from './order';
import { deletePrefix, getJson, putJson, rewriteJson } from './store';
import { shared } from './shared';
import { TERMS } from './terms';

/** A random ID (nine random bytes, base64url) after a prefix that says what it names (c_, p_, w_). */
export const newId = (prefix = '') => `${prefix}${randomBytes(9).toString('base64url')}`;
/** The time now as an ISO 8601 string, as every record keeps it. */
export const now = () => new Date().toISOString();

/** Something asked for that is not there (an organisation, workshop, file, skill…); the API answers it with 404 and its message. */
export class NotFound extends Error { constructor(what = 'Not found.') { super(what); } }

const root = (user: User) => `u/${user.partition}`;
/** The store keys of a workspace's records, all under u/<partition>/, a hash of the sign-in, so that no key names anyone. */
export const keys = {
  tree: (u: User) => `${root(u)}/tree.json`,
  // A service owner working in a colleague's workspace keeps their own settings and GitHub Copilot connection; a paired Autopilot uses its owner's.
  settings: (u: User) => `${root(runsAs(u))}/settings.json`,
  github: (u: User) => `${root(runsAs(u))}/github.json`,
  workshop: (u: User, id: string) => `${root(u)}/w/${id}/workshop.json`,
  workshopDir: (u: User, id: string) => `${root(u)}/w/${id}/`,
  evidence: (u: User, wid: string, eid: string, part: string) => `${root(u)}/w/${wid}/evidence/${eid}/${part}`,
  evidenceDir: (u: User, wid: string, eid: string) => `${root(u)}/w/${wid}/evidence/${eid}/`,
  skillDir: (u: User, wid: string, sid: string) => `${root(u)}/w/${wid}/skills/${sid}/`,
  skillVersion: (u: User, wid: string, sid: string, v: number) => `${root(u)}/w/${wid}/skills/${sid}/v${v}.json`,
};

/** In-process write serialisation (one replica): read-modify-write never interleaves for a key. */
const chains = shared('chains', () => new Map<string, Promise<unknown>>());
/** Runs the work for a key once all the work queued before it for that key in this process has finished, whether or not it failed. */
export function serialise<T>(key: string, work: () => Promise<T>): Promise<T> {
  const previous = chains.get(key) ?? Promise.resolve();
  const next = previous.then(work, work);
  const settled = next.then(() => undefined, () => undefined);
  chains.set(key, settled);
  void settled.then(() => { if (chains.get(key) === settled) chains.delete(key); });
  return next;
}

const emptyTree = (): Tree => ({ version: 1, customers: [], processes: [], workshops: [] });

/** The workspace's tree: its organisations, processes and workshop references (empty when there are none yet). */
export async function readTree(user: User): Promise<Tree> {
  return (await getJson<Tree>(keys.tree(user))) ?? emptyTree();
}

/** Changes the workspace's tree and saves it: one change at a time in this process, without losing another replica's change. */
export function updateTree<T>(user: User, change: (tree: Tree) => T | Promise<T>): Promise<T> {
  return serialise(keys.tree(user), () => rewriteJson(keys.tree(user), emptyTree, change));
}

const clean = (name: unknown, max = 120) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** An account number as people type it ("1234567", " 1 234 567 "), or nothing when left blank. Anything else is refused. */
export async function parseTpid(value: unknown): Promise<number | undefined> {
  if (value === undefined || value === null || String(value).trim() === '') return undefined;
  const digits = String(value).replace(/[\s,.]/g, '');
  const n = /^\d{1,12}$/.test(digits) ? Number(digits) : NaN;
  if (!Number.isSafeInteger(n) || n <= 0) {
    const { BadRequest } = await import('./http');
    throw new BadRequest(`${TERMS.anAccountNumber} is a whole number, such as 1234567.`);
  }
  return n;
}

/** One organisation for each account: an account number another organisation already has is refused, naming that organisation. */
async function freeTpid(tree: Tree, tpid: number | undefined, self?: string): Promise<void> {
  const other = tpid ? tree.customers.find((c) => c.tpid === tpid && c.id !== self && !c.sample) : undefined;
  if (!other) return;
  const { BadRequest } = await import('./http');
  throw new BadRequest(`${other.name} already has ${TERMS.accountNumber} ${tpid}.`);
}

/** Adds an organisation (or the sample organisation) to the workspace; refuses a blank name, and an account number another organisation already has. */
export async function createCustomer(user: User, name: string, sample = false, details: { tpid?: number } = {}): Promise<Customer> {
  const value = clean(name);
  if (!value) throw new Error('A name is required.');
  if (details.tpid) await freeTpid(await readTree(user), details.tpid);
  return updateTree(user, async (tree) => {
    await freeTpid(tree, details.tpid);
    const customer: Customer = { id: newId('c_'), name: value, createdAt: now(), ...(sample ? { sample } : {}), ...(details.tpid ? { tpid: details.tpid } : {}) };
    tree.customers.push(customer);
    return customer;
  });
}

/** Adds a team, process or function under one of the workspace's organisations; refuses a blank name or an unknown organisation. */
export async function createProcess(user: User, customerId: string, name: string, extra: Partial<Pick<Process, 'account' | 'industry' | 'region' | 'businessUnit' | 'summary'>> = {}): Promise<Process> {
  const value = clean(name);
  if (!value) throw new Error('A name is required.');
  return updateTree(user, (tree) => {
    if (!tree.customers.some((c) => c.id === customerId)) throw new NotFound('Organisation not found.');
    const process: Process = { id: newId('p_'), customerId, name: value, createdAt: now(), ...definedOnly({ ...extra, businessUnit: extra.businessUnit && clean(extra.businessUnit, 80) }) };
    tree.processes.push(process);
    return process;
  });
}

const definedOnly = <T extends object>(value: T): Partial<T> => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;
const sameName = (a: string, b: string) => clean(a, 400).toLowerCase() === clean(b, 400).toLowerCase();

/**
 * A process under the organisation for that account, in one save: the organisation with the account number given, else the one with that name
 * (unless it has another number: then it is another account), else a new organisation. An organisation found without a number takes the one given.
 */
export async function createCustomerProcess(user: User, customerName: string, processName: string, extra: Partial<Pick<Process, 'account' | 'industry' | 'region' | 'businessUnit' | 'summary'>> = {}): Promise<{ customer: Customer; process: Process; newCustomer: boolean }> {
  const customerValue = clean(customerName);
  const processValue = clean(processName);
  if (!customerValue || !processValue) throw new Error('A name is required.');
  const tpid = extra.account?.tpid;
  return updateTree(user, (tree) => {
    const live = tree.customers.filter((c) => !c.sample);
    let customer = (tpid ? live.find((c) => c.tpid === tpid) : undefined)
      ?? live.find((c) => sameName(c.name, customerValue) && (!tpid || !c.tpid || c.tpid === tpid));
    const newCustomer = !customer;
    if (!customer) {
      customer = { id: newId('c_'), name: customerValue, createdAt: now(), ...(tpid ? { tpid } : {}) };
      tree.customers.push(customer);
    } else if (tpid && !customer.tpid && !live.some((c) => c.tpid === tpid)) customer.tpid = tpid;
    const process: Process = { id: newId('p_'), customerId: customer.id, name: processValue, createdAt: now(), ...definedOnly(extra) };
    tree.processes.push(process);
    return { customer, process, newCustomer };
  });
}

/**
 * An organisation's name and account number, or a team, process or function's name and the part of the business it is in (a subsidiary, a franchise
 * or a business unit). A blank account number or part of the business clears it.
 */
export async function editItem(user: User, kind: 'customer' | 'process', id: string, changes: { name?: string; tpid?: number | null; businessUnit?: string | null }): Promise<void> {
  const tree = await readTree(user);
  const item = kind === 'customer' ? tree.customers.find((c) => c.id === id) : tree.processes.find((p) => p.id === id);
  if (!item) throw new NotFound(kind === 'customer' ? 'Organisation not found.' : 'Process not found.');
  if (kind === 'customer' && changes.tpid) await freeTpid(tree, changes.tpid, id);
  await updateTree(user, async (t) => {
    if (kind === 'customer') {
      const c = t.customers.find((x) => x.id === id);
      if (!c) throw new NotFound('Organisation not found.');
      if (changes.tpid !== undefined) {
        await freeTpid(t, changes.tpid ?? undefined, id);
        if (changes.tpid) c.tpid = changes.tpid; else delete c.tpid;
      }
    } else {
      const p = t.processes.find((x) => x.id === id);
      if (!p) throw new NotFound('Process not found.');
      if (changes.businessUnit !== undefined) {
        const unit = clean(changes.businessUnit ?? '', 80);
        if (unit) p.businessUnit = unit; else delete p.businessUnit;
      }
    }
  });
  if (changes.name !== undefined && clean(changes.name) !== item.name) await rename(user, kind, id, changes.name);
}

/**
 * Creates a workshop under a process, from a seed when given (named "Workshop" when the name is blank), and lists it in the tree: at the
 * top of a process whose workshops the person has put in order, else at the end.
 */
export async function createWorkshop(user: User, processId: string, name: string, seed?: Partial<Workshop>): Promise<Workshop> {
  const value = clean(name) || 'Workshop';
  const tree = await readTree(user);
  const process = tree.processes.find((p) => p.id === processId);
  if (!process) throw new NotFound('Process not found.');
  const customer = tree.customers.find((c) => c.id === process.customerId)!;
  const at = now();
  const workshop: Workshop = {
    id: newId('w_'), customerId: customer.id, processId, name: value, createdAt: at, updatedAt: at,
    context: { customer: customer.name, process: process.name }, notes: '', evidence: [],
    suggestions: [], toolNeeds: [], servers: [], skills: [], ...seed,
  };
  await putJson(keys.workshop(user, workshop.id), workshop);
  await updateTree(user, (t) => {
    const ref: WorkshopRef = { id: workshop.id, processId, name: value, createdAt: at, updatedAt: at, ...(workshop.engagement?.stage ? { stage: workshop.engagement.stage } : {}) };
    // In a process whose workshops the person has put in order, a new one goes at the top.
    const first = t.processes.find((p) => p.id === processId)?.workshopsOrdered ? t.workshops.findIndex((w) => w.processId === processId) : -1;
    if (first >= 0) t.workshops.splice(first, 0, ref);
    else t.workshops.push(ref);
  });
  return workshop;
}

/** Renames an organisation, process or workshop; an organisation's or process's name is copied into each of its workshops too. */
export async function rename(user: User, kind: 'customer' | 'process' | 'workshop', id: string, name: string): Promise<void> {
  const value = clean(name);
  if (!value) throw new Error('A name is required.');
  await updateTree(user, (tree) => {
    const list = kind === 'customer' ? tree.customers : kind === 'process' ? tree.processes : tree.workshops;
    const item = list.find((x) => x.id === id);
    if (!item) throw new NotFound();
    item.name = value;
  });
  if (kind === 'workshop') await updateWorkshop(user, id, (w) => { w.name = value; });
  else {
    const tree = await readTree(user);
    const affected = tree.workshops.filter((w) => {
      const p = tree.processes.find((x) => x.id === w.processId);
      return kind === 'process' ? w.processId === id : p?.customerId === id;
    });
    for (const ref of affected) {
      await updateWorkshop(user, ref.id, (w) => {
        const p = tree.processes.find((x) => x.id === w.processId);
        const c = tree.customers.find((x) => x.id === p?.customerId);
        w.context = { customer: c?.name ?? w.context.customer, process: p?.name ?? w.context.process };
      }).catch(() => undefined);
    }
  }
}

/**
 * Put the organisations, the processes of one organisation or the workshops of one process (`parentId`) in the person's own order.
 * `ids` must name every item of that list once; the items of other lists keep their places. A process whose workshops were
 * put in order shows them in that order from then on, rather than the latest first.
 */
export async function reorder(user: User, kind: 'customer' | 'process' | 'workshop', parentId: string | undefined, ids: string[]): Promise<void> {
  // Imported when needed: lib/http imports this module.
  const { BadRequest } = await import('./http');
  if (!['customer', 'process', 'workshop'].includes(kind) || !Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) throw new BadRequest('Invalid request body.');
  await updateTree(user, (tree) => {
    if (kind === 'process' && !tree.customers.some((c) => c.id === parentId)) throw new NotFound('Organisation not found.');
    const parent = kind === 'workshop' ? tree.processes.find((p) => p.id === parentId) : undefined;
    if (kind === 'workshop' && !parent) throw new NotFound('Process not found.');
    const list: { id: string }[] = kind === 'customer' ? tree.customers
      : kind === 'process' ? tree.processes.filter((p) => p.customerId === parentId)
        : tree.workshops.filter((w) => w.processId === parentId);
    const named = new Set(ids);
    if (named.size !== ids.length || ids.length !== list.length || list.some((item) => !named.has(item.id))) {
      throw new BadRequest('This list has changed since you opened it. Try again.');
    }
    if (kind === 'customer') tree.customers = inOrder(tree.customers, ids);
    else if (kind === 'process') tree.processes = inOrder(tree.processes, ids);
    else {
      tree.workshops = inOrder(tree.workshops, ids);
      parent!.workshopsOrdered = true;
    }
  });
}

/**
 * Move a workshop, with everything in it, under another process of the same workspace (of the same organisation or another), for example to
 * bring together the work of an organisation entered twice. Its files stay where they are, keyed by the workshop; the tree and the workshop's
 * own organisation and process change.
 */
export async function moveWorkshop(user: User, workshopId: string, processId: string): Promise<{ customerId: string; processId: string; customer: string; process: string; moved: boolean }> {
  const target = await updateTree(user, (tree) => {
    const ref = tree.workshops.find((w) => w.id === workshopId);
    if (!ref) throw new NotFound('Workshop not found.');
    const process = tree.processes.find((p) => p.id === processId);
    if (!process) throw new NotFound('Process not found.');
    const customer = tree.customers.find((c) => c.id === process.customerId);
    if (!customer) throw new NotFound('Organisation not found.');
    const moved = ref.processId !== processId;
    if (moved) {
      tree.workshops = tree.workshops.filter((w) => w.id !== workshopId);
      ref.processId = processId;
      // In a process whose workshops the person has put in order, it goes at the top, as a new one does.
      const first = process.workshopsOrdered ? tree.workshops.findIndex((w) => w.processId === processId) : -1;
      if (first >= 0) tree.workshops.splice(first, 0, ref);
      else tree.workshops.push(ref);
    }
    return { customerId: customer.id, processId, customer: customer.name, process: process.name, moved };
  });
  await updateWorkshop(user, workshopId, (w) => {
    w.customerId = target.customerId;
    w.processId = target.processId;
    w.context = { customer: target.customer, process: target.process };
  });
  return target;
}

/**
 * Move a team, process or function, with all its workshops, to another organisation of the same workspace, for example a team entered under
 * the wrong organisation. Each workshop's own organisation changes too; the sample organisation cannot receive work, as resetting it would lose it.
 */
export async function moveProcess(user: User, processId: string, customerId: string): Promise<{ customerId: string; customer: string; processId: string; process: string; moved: boolean }> {
  const target = await updateTree(user, (tree) => {
    const process = tree.processes.find((p) => p.id === processId);
    if (!process) throw new NotFound('Process not found.');
    const customer = tree.customers.find((c) => c.id === customerId);
    if (!customer) throw new NotFound('Organisation not found.');
    if (customer.sample) throw new Error('Work cannot be moved into the sample organisation.');
    const moved = process.customerId !== customerId;
    if (moved) {
      tree.processes = tree.processes.filter((p) => p.id !== processId);
      process.customerId = customerId;
      tree.processes.push(process);
    }
    return { customerId, customer: customer.name, processId, process: process.name, moved, workshops: tree.workshops.filter((w) => w.processId === processId).map((w) => w.id) };
  });
  for (const id of target.workshops) {
    await updateWorkshop(user, id, (w) => {
      w.customerId = target.customerId;
      w.context = { customer: target.customer, process: target.process };
    }).catch(() => undefined);
  }
  return { customerId: target.customerId, customer: target.customer, processId: target.processId, process: target.process, moved: target.moved };
}

/**
 * Deletes an organisation, process or workshop with everything under it: each workshop's files, its demo MCP servers (their links stop
 * answering) and the connector's index of its files. Returns how many workshops went.
 */
export async function remove(user: User, kind: 'customer' | 'process' | 'workshop', id: string): Promise<{ workshops: number }> {
  const doomed = await updateTree(user, (tree) => {
    let processIds: string[] = [];
    let workshopIds: string[] = [];
    if (kind === 'customer') {
      if (!tree.customers.some((c) => c.id === id)) throw new NotFound();
      processIds = tree.processes.filter((p) => p.customerId === id).map((p) => p.id);
      tree.customers = tree.customers.filter((c) => c.id !== id);
    } else if (kind === 'process') {
      if (!tree.processes.some((p) => p.id === id)) throw new NotFound();
      processIds = [id];
    } else {
      if (!tree.workshops.some((w) => w.id === id)) throw new NotFound();
      workshopIds = [id];
    }
    workshopIds.push(...tree.workshops.filter((w) => processIds.includes(w.processId)).map((w) => w.id));
    tree.processes = tree.processes.filter((p) => !processIds.includes(p.id));
    tree.workshops = tree.workshops.filter((w) => !workshopIds.includes(w.id));
    return workshopIds;
  });
  for (const wid of doomed) await deleteWorkshopData(user, wid);
  return { workshops: doomed.length };
}

async function deleteWorkshopData(user: User, wid: string): Promise<void> {
  const workshop = await getJson<Workshop>(keys.workshop(user, wid));
  if (workshop) {
    const { revokeDemoServer } = await import('./mcp/servers');
    for (const server of workshop.servers) if (server.kind === 'demo' && server.token) await revokeDemoServer(server.token).catch(() => undefined);
  }
  await deletePrefix(keys.workshopDir(user, wid));
  // The files the Cowork connector made went with the folder; its index of them is tidied too.
  const { forgetWorkshop } = await import('./studio-mcp/artifacts');
  await forgetWorkshop(user, wid).catch(() => undefined);
}

const WORKSHOP_ID = /^w_[A-Za-z0-9_-]{6,40}$/;

/** A workshop of the workspace; an ID of the wrong shape is never looked up, and a missing workshop is NotFound. */
export async function getWorkshop(user: User, id: string): Promise<Workshop> {
  if (!WORKSHOP_ID.test(id)) throw new NotFound('Workshop not found.');
  const workshop = await getJson<Workshop>(keys.workshop(user, id));
  if (!workshop) throw new NotFound('Workshop not found.');
  return workshop;
}

/**
 * Changes a workshop and saves it, one change at a time in this process and without losing another replica's change, then brings its
 * entry in the tree up to date (when it changed, whether it is analysed, its stage) without waiting for that.
 */
export function updateWorkshop<T = void>(user: User, id: string, change: (w: Workshop) => T | Promise<T>): Promise<T> {
  return serialise(keys.workshop(user, id), async () => {
    if (!WORKSHOP_ID.test(id)) throw new NotFound('Workshop not found.');
    let updatedAt = now();
    let progress: Pick<WorkshopRef, 'analysed' | 'stage'> = {};
    const result = await rewriteJson<Workshop, T>(keys.workshop(user, id), () => { throw new NotFound('Workshop not found.'); }, async (workshop) => {
      const value = await change(workshop);
      workshop.updatedAt = updatedAt = now();
      progress = { analysed: Boolean(workshop.analysedAt), ...(workshop.engagement?.stage ? { stage: workshop.engagement.stage } : {}) };
      return value;
    });
    void updateTree(user, (tree) => {
      const ref = tree.workshops.find((w) => w.id === id);
      if (ref) { ref.updatedAt = updatedAt; ref.analysed = progress.analysed; if (progress.stage) ref.stage = progress.stage; }
    }).catch(() => undefined);
    return result;
  });
}

/** The signed-in person's settings (empty when none are saved); a service owner in a colleague's workspace keeps their own. */
export async function readSettings(user: User): Promise<Settings> {
  return (await getJson<Settings>(keys.settings(user))) ?? {};
}

/** Saves the signed-in person's settings in place of those kept. */
export async function writeSettings(user: User, settings: Settings): Promise<void> {
  await putJson(keys.settings(user), settings);
}
