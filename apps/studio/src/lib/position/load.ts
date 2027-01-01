import { getWorkshop, readTree } from '../data';
import type { User } from '../identity/session';
import type { Workshop, WorkshopReview } from '../model';
import { readIndex } from '../studio-mcp/artifacts';
import { CODES, ToolError } from '../studio-mcp/errors';
import { workshopUrl } from '../studio-mcp/views';
import { nameFits } from './customer';
import type { AccountPosition } from './index';
import { customerJourney, type CustomerJourney, type Stage, type WorkshopJourney } from './journey';

/** customer_id: one organisation by the Studio's own ID (the home page's progress panel); the connector finds organisations by name or account number. */
export type JourneyQuery = { customer_name?: string; tpid?: number; workshop_id?: string; customer_id?: string; limit?: number };

/** The decks made for each workshop, from one read of the artifact index. */
const decksIn = (index: Awaited<ReturnType<typeof readIndex>>) => (wid: string) => index
  .filter((a) => a.workshop_id === wid && a.kind === 'presentation' && a.deck && !a.superseded_by)
  .map((a) => ({ style: a.deck!.style, variant: a.deck!.variant, created_at: a.created_at }));

/**
 * Where each of a person's organisations is on the journey: newest first, at most `limit` organisations (default 10) and twelve
 * workshops each, from their tree, their workshops and the decks made (one read of the artifact index). The sample organisation is left out.
 */
export async function journeys(user: User, q: JourneyQuery): Promise<{ customers: CustomerJourney[] }> {
  return { customers: (await loadJourneys(user, q)).customers };
}

/** The journeys, and the workshops each organisation's journey was made from (in the same order). */
async function loadJourneys(user: User, q: JourneyQuery): Promise<{ customers: CustomerJourney[]; workshops: Workshop[][] }> {
  const [tree, index] = await Promise.all([readTree(user), readIndex(user)]);
  const customers = new Map(tree.customers.filter((c) => !c.sample).map((c) => [c.id, c]));
  const processes = new Map(tree.processes.filter((pr) => customers.has(pr.customerId)).map((pr) => [pr.id, pr]));
  const customerOf = (processId: string) => processes.get(processId)!.customerId;
  const tpidOf = (customerId: string) => customers.get(customerId)?.tpid ?? tree.processes.find((pr) => pr.customerId === customerId && pr.account?.tpid)?.account?.tpid;
  let refs = tree.workshops.filter((w) => processes.has(w.processId));
  if (q.workshop_id) {
    const one = refs.find((w) => w.id === q.workshop_id);
    if (!one) throw new ToolError(CODES.NOT_FOUND, `Workshop ${q.workshop_id} was not found.`, 'Find the organisation\'s workshops with get_journey and the organisation\'s name.');
    refs = refs.filter((w) => customerOf(w.processId) === customerOf(one.processId));
  }
  if (q.customer_name?.trim()) {
    // The words typed, or a name like them: "Contoso" also finds "Contoso Insurance Services", "Fabrikam Group" finds "Fabrikam".
    const want = q.customer_name.trim();
    refs = refs.filter((w) => nameFits(customers.get(customerOf(w.processId))!.name, want));
  }
  if (q.tpid) refs = refs.filter((w) => tpidOf(customerOf(w.processId)) === q.tpid);
  if (q.customer_id) refs = refs.filter((w) => customerOf(w.processId) === q.customer_id);
  refs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const limit = Math.min(Math.max(q.limit ?? 10, 1), 20);
  const byCustomer = new Map<string, typeof refs>();
  for (const r of refs) {
    const cid = customerOf(r.processId);
    if (!byCustomer.has(cid) && byCustomer.size >= limit) continue;
    const list = byCustomer.get(cid) ?? [];
    if (list.length < 12) list.push(r);
    byCustomer.set(cid, list);
  }
  const decksOf = decksIn(index);
  const out: CustomerJourney[] = [];
  const loaded: Workshop[][] = [];
  for (const [cid, list] of byCustomer) {
    const ws = (await Promise.all(list.map((r) => getWorkshop(user, r.id).catch(() => null)))).filter((w): w is Workshop => Boolean(w));
    const journey = customerJourney(customers.get(cid)!.name, tpidOf(cid), ws.map((w) => ({ w, decks: decksOf(w.id) })));
    out.push({ ...journey, workshops: journey.workshops.map((w) => ({ ...w, web_url: workshopUrl(w.workshop_id) })) });
    loaded.push(ws);
  }
  return { customers: out, workshops: loaded };
}

/** How far one workshop has got: the moment it is at, and how many of its moments are done. */
export type WorkshopStatus = { workshop_id: string; current: Stage; done: number; total: number };
/**
 * How far a team, process or function has got: the moment of its furthest workshop (the newest of them on a tie), the next step to say
 * in Cowork, and the latest monthly review among its workshops.
 */
export type AreaStatus = WorkshopStatus & { process_id: string; next: { stage: Stage; say: string }; review?: WorkshopReview };
/** Where an organisation's work is, for the home page: the account plan's workshop and position date, each team's status, each workshop's. */
export type CustomerAreas = { account?: { workshop_id: string; as_at?: string }; areas: AreaStatus[]; workshops: WorkshopStatus[] };

/** The newest workshops an organisation's status reads: plenty for an organisation worked in many places. */
const AREA_READS = 80;

/**
 * Where an organisation's work is, for the home page: each team, process or function with how far it has got, each workshop's moment, and
 * the account plan Cowork keeps for the organisation (its date; it is not a piece of work). The sample organisation has none. No model runs.
 */
export async function customerAreas(user: User, customerId: string): Promise<CustomerAreas> {
  const [tree, index] = await Promise.all([readTree(user), readIndex(user)]);
  const customer = tree.customers.find((c) => c.id === customerId && !c.sample);
  if (!customer) return { areas: [], workshops: [] };
  const processes = new Set(tree.processes.filter((pr) => pr.customerId === customerId).map((pr) => pr.id));
  const refs = tree.workshops.filter((w) => processes.has(w.processId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, AREA_READS);
  const loaded: Workshop[] = [];
  for (let i = 0; i < refs.length; i += 8) {
    loaded.push(...(await Promise.all(refs.slice(i, i + 8).map((r) => getWorkshop(user, r.id).catch(() => null)))).filter((w): w is Workshop => Boolean(w)));
  }
  const decksOf = decksIn(index);
  const journey = customerJourney(customer.name, customer.tpid, loaded.map((w) => ({ w, decks: decksOf(w.id) })));
  const processOf = new Map(refs.map((r) => [r.id, r.processId]));
  const status = (w: WorkshopJourney): WorkshopStatus => ({ workshop_id: w.workshop_id, current: w.current, done: w.steps.filter((s) => s.done).length, total: w.steps.length });
  const plan = journey.workshops.find((w) => w.kind === 'account');
  const work = journey.workshops.filter((w) => w.kind !== 'account');
  const byArea = new Map<string, WorkshopJourney[]>();
  for (const w of work) {
    const at = processOf.get(w.workshop_id);
    if (at) byArea.set(at, [...(byArea.get(at) ?? []), w]);
  }
  // The journeys come newest first, so the first of the furthest is the newest of them.
  const areas = [...byArea].map(([processId, list]): AreaStatus => {
    const lead = list.reduce((best, w) => (status(w).done > status(best).done ? w : best), list[0]);
    const review = list.flatMap((w) => (w.review ? [w.review] : [])).sort((a, b) => b.date.localeCompare(a.date))[0];
    return { process_id: processId, ...status(lead), next: { stage: lead.next.stage, say: lead.next.say }, ...(review ? { review } : {}) };
  });
  return {
    ...(plan ? { account: { workshop_id: plan.workshop_id, ...(journey.position?.workshop_id === plan.workshop_id ? { as_at: journey.position.as_at } : {}) } } : {}),
    areas, workshops: work.map(status),
  };
}

/**
 * A workshop's organisation's journey, its newest account position (kept on its account workshop, or on this one) and the organisation's
 * workshops (up to twelve, the newest), whose engagements say which teams' work was chosen. A workshop with no journey (the sample
 * organisation's) has no position and no other workshops: its decks are drawn without them.
 */
export async function customerPosition(user: User, workshopId: string): Promise<{ journey?: CustomerJourney; position?: AccountPosition; workshopId?: string; workshops?: Workshop[] }> {
  const found = await loadJourneys(user, { workshop_id: workshopId }).catch((error: unknown) => {
    if (error instanceof ToolError && error.code === CODES.NOT_FOUND) return undefined;
    throw error;
  });
  if (!found) return {};
  const { customers, workshops: loaded } = found;
  const journey = customers[0];
  const workshops = loaded[0] ?? [];
  const at = journey?.position?.workshop_id;
  const position = at ? (workshops.find((w) => w.id === at) ?? await getWorkshop(user, at)).position : undefined;
  return { journey, position, workshops, ...(at ? { workshopId: at } : {}) };
}
