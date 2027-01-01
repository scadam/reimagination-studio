import type { Customer, Tree } from '../model';

/*
 * Which of the person's organisations an account belongs to. Another system names the account ("Woodgrove", "WOODGROVE GROUP PLC") and the
 * Studio names the organisation as the person typed it ("Woodgrove Insurance and Money Services", "Woodgrove"): the same account must not
 * become a second organisation, and a near match must not be guessed. Pure: the adapter reads the tree and makes what is needed.
 */

/** Where an organisation's position is kept when it has no workshop of its own to keep it on. */
export const ACCOUNT_PROCESS = 'Account plan';
/** The name of the workshop, under the account plan process, that keeps an organisation's position. */
export const ACCOUNT_WORKSHOP = 'Account briefing';
/** Whether a process is the one that keeps an organisation's account plan, rather than a piece of its work. */
export const isAccountProcess = (name?: string) => (name ?? '').trim().toLowerCase() === ACCOUNT_PROCESS.toLowerCase();

// Words that say what kind of company it is, not which one.
const LEGAL = new Set(['plc', 'ltd', 'limited', 'llc', 'llp', 'lp', 'inc', 'incorporated', 'corp', 'corporation', 'co', 'company', 'group', 'holdings',
  'holding', 'sa', 'ag', 'nv', 'bv', 'gmbh', 'spa', 'se', 'ab', 'asa', 'oy', 'oyj', 'pty', 'kk', 'the']);
// First words that many unrelated companies share: on their own they do not make two names alike.
const COMMON = new Set(['bank', 'royal', 'national', 'first', 'united', 'british', 'general', 'american', 'international', 'global', 'new', 'city',
  'state', 'central', 'standard', 'western', 'eastern', 'northern', 'southern', 'great', 'european', 'world']);

/** A name's words, without accents, punctuation or legal forms: "LARKFIELD GROUP PLC" and "Larkfield" are both ["larkfield"]. */
export function nameWords(name: string): string[] {
  return name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ')
    .trim().split(' ').filter((w) => w && !LEGAL.has(w));
}

/**
 * same: the same company written differently ("Thornbury Bank PLC", "THORNBURY BANK"); similar: possibly the same account (one name starts
 * with the other, "Woodgrove" and "Woodgrove Insurance and Money Services", or both start with the same distinctive word, "Woodgrove IMS");
 * different otherwise.
 */
export function nameRelation(a: string, b: string): 'same' | 'similar' | 'different' {
  const x = nameWords(a), y = nameWords(b);
  if (!x.length || !y.length) return a.trim().toLowerCase() === b.trim().toLowerCase() ? 'same' : 'different';
  if (x.join(' ') === y.join(' ') || x.join('') === y.join('')) return 'same';
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (short.every((w, i) => long[i] === w)) return 'similar';
  if (short[0] === long[0] && short[0].length >= 4 && !COMMON.has(short[0])) return 'similar';
  return 'different';
}

/** Which organisation a position goes to: one found (and by what), several to ask the person about, or none yet. */
export type CustomerMatch =
  | { kind: 'found'; customer: Customer; by: 'customer_name' | 'tpid' | 'account_name' }
  | { kind: 'ask'; candidates: Customer[] }
  | { kind: 'none' };

/**
 * The organisation a position goes to. The name the Studio knows (customer_name) wins; without it the account's number, then its name. A name
 * that is only similar to one or more organisations, or a number kept on several, is never guessed: the person is asked. new_customer makes a
 * organisation of that name unless one has exactly that name already.
 */
export function matchCustomer(tree: Pick<Tree, 'customers' | 'processes'>, q: { customerName?: string; accountName: string; tpid?: number; newCustomer?: boolean }): CustomerMatch {
  const live = tree.customers.filter((c) => !c.sample);
  const asked = q.customerName?.trim() || undefined;
  const named = (n: string) => {
    const exact = live.filter((c) => c.name.trim().toLowerCase() === n.toLowerCase());
    return exact.length ? exact : live.filter((c) => nameRelation(c.name, n) === 'same');
  };
  const near = (n?: string) => (n ? live.filter((c) => nameRelation(c.name, n) === 'similar') : []);
  const unique = (list: Customer[]) => [...new Map(list.map((c) => [c.id, c])).values()];
  const own = named(asked ?? q.accountName.trim());
  const by = asked ? 'customer_name' as const : 'account_name' as const;
  if (q.newCustomer) return own.length === 1 ? { kind: 'found', customer: own[0], by } : { kind: 'none' };
  const tpidOwners = q.tpid ? new Set([...tree.customers.filter((c) => c.tpid === q.tpid).map((c) => c.id), ...tree.processes.filter((pr) => pr.account?.tpid === q.tpid).map((pr) => pr.customerId)]) : new Set<string>();
  const byTpid = live.filter((c) => tpidOwners.has(c.id));
  if (asked) {
    if (own.length === 1) return { kind: 'found', customer: own[0], by };
    const pool = unique([...own, ...byTpid, ...near(asked), ...near(q.accountName)]);
    return pool.length ? { kind: 'ask', candidates: pool } : { kind: 'none' };
  }
  const strong = unique([...byTpid, ...own]);
  if (strong.length === 1) return { kind: 'found', customer: strong[0], by: byTpid.length ? 'tpid' : 'account_name' };
  const pool = unique([...strong, ...near(q.accountName)]);
  return pool.length ? { kind: 'ask', candidates: pool } : { kind: 'none' };
}

/** Whether an organisation's name is what someone looking for `query` means: it contains the words typed, or is the same or a similar name. */
export const nameFits = (name: string, query: string) => name.toLowerCase().includes(query.trim().toLowerCase()) || nameRelation(name, query) !== 'different';
