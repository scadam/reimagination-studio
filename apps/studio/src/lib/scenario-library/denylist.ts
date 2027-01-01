import { hasPhone, withoutGuids, withoutUrls } from '../export/contacts';

/**
 * Gate 1 of a promotion, deterministic: everything that could identify the organisation or the project a skill was forged for (the
 * organisation's names, its account number and identifiers, the specific words of the workshop's and the process's names, the people, email
 * addresses, domains and host names in the evidence and the package, the demo servers' addresses and tokens, the brand colours and the
 * logo files), and a scan of text for any of it: case-insensitive and by whole word, the account number's digits however they are grouped, and
 * any email address, link or telephone number that is not one the library itself uses. A single word goes on the list only when it is
 * not one of the generic words the library's own skills and the authoring guides use, so that "Works" in "Adventure Works" never blocks
 * the word "works". A group of skills promoted as one has a list made for each skill's own workshop, merged into one.
 */

/** Where a term on the list comes from, which a finding repeats so a person can see why it matters. */
export type DenyKind =
  | 'customer' | 'account' | 'workshop' | 'person' | 'email' | 'domain' | 'host' | 'server' | 'colour' | 'file'
  | 'organisation' | 'project' | 'system' | 'place' | 'code';
/** One thing that must not appear in a promoted skill, and why. */
export type DenyTerm = { term: string; kind: DenyKind };
/** The deny-list: the terms, the identifiers found by their digits, and the brand colours. */
export type DenyList = { terms: DenyTerm[]; digits: string[]; colours: string[] };

/** What the Studio holds about a workshop and its organisation that the deny-list is made from. */
export type DenySource = {
  customer: string;
  /** The other names of the same account in the tree (organisations with the same account number). */
  otherNames?: string[];
  tpid?: number;
  account?: { msxAccountId?: string; opportunityNumbers?: string[]; engagementHubId?: string };
  workshop?: string;
  process?: string;
  businessUnit?: string;
  people?: string[];
  /** Names a model found in the evidence and the package: organisations, projects, systems, places and other identifiers. */
  named?: DenyTerm[];
  /** The evidence's and the package's text, for the email addresses, domains, host names and the people named beside an address. */
  texts?: string[];
  servers?: { url?: string; token?: string }[];
  colours?: string[];
  /** The names of the logos and other pictures the package carried. */
  files?: string[];
  /** The skill's own name and title: their words describe the work, so they never go on the list unless the organisation's names use them. */
  job?: string[];
};

/** One thing the scan found: the file, what kind of thing it is, the text matched, its line and a little of the text around it. */
export type Finding = { file: string; kind: DenyKind | 'url' | 'phone' | 'picture' | 'identifier'; match: string; line: number; context: string };
/** A file to scan: its path in the package (or the place it stands for) and its text; markup (a page's HTML) is not read for telephone numbers, nor its CSS and code for names. */
export type ScanFile = { path: string; text: string; markup?: boolean };

/**
 * Very common English words, generic in any text, besides the words the library and the guides use: the most frequent words, and the
 * plain words organisations, projects, systems and places are named with ("Dell Technologies", "Project Harrowgate", "Leeds store
 * hub"), so that only the name itself goes on the list.
 */
const COMMON = `a about above across after again against all almost also always am among an and any are around as at away back be
because been before being below between both but by can could did do does doing done down during each either else enough even ever
every few first for from further get gets go goes going good got great had has have having he her here hers him his how however i if
in into is it its itself just keep kept last least less let like made make makes many may me might more most much must my near need
needs never new next no nor not now of off often on once one only or other others our ours out over own part per put rather really
right same see seen she should show shows since so some still such take than that the their theirs them then there these they this
those through to too under until up upon us use used uses using very was we well were what when where whether which while who whom
whose why will with within without work works working would yes yet you your yours
group holdings international limited ltd plc inc llc corp corporation company co bank services solutions systems global partners
technologies technology consulting consultants associates enterprises ventures capital investments industries industrial trading
distribution distributors reseller resellers wholesale retail supplies supply logistics foods digital data cloud network networks
software labs lab studio media management agency council authority trust foundation institute university college school hospital
clinic project projects programme programmes program programs initiative initiatives platform portal simulator sandbox demo pilot
server servers hub store stores centre center office offices house park street road building site sites plant depot depots region
regional north south east west central national united business confidential internal draft final shared documents logo team unit
division department operations finance financial accounts payable receivable procurement purchasing sales marketing service`;
const COMMON_WORDS = new Set(COMMON.split(/\s+/).filter(Boolean));

const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu;
/** The words of a text in lower case. */
export const words = (text: string) => (text.toLowerCase().match(WORD) ?? []).map((w) => w.replace(/['’].*$/, ''));

/** The generic vocabulary: the common words above and every word of the texts given (the library's catalogue, the authoring guides). */
export function vocabulary(texts: string[]): Set<string> {
  const out = new Set(COMMON_WORDS);
  for (const t of texts) for (const w of words(t)) out.add(w);
  return out;
}

/** Domains anyone uses, which name no organisation: mail and cloud services, standards bodies, governments and the reserved example domains. */
const PUBLIC_DOMAINS = /(^|\.)(example(\.(com|org|net))?|microsoft\.com|office\.com|office365\.com|outlook\.com|hotmail\.com|live\.com|gmail\.com|googlemail\.com|yahoo\.com|icloud\.com|github\.com|githubusercontent\.com|github\.io|linkedin\.com|google\.com|bing\.com|aka\.ms|w3\.org|json-schema\.org|schema\.org|ietf\.org|iso\.org|wikipedia\.org|adaptivecards\.io|openxmlformats\.org|sharepoint\.com|teams\.microsoft\.com|azurewebsites\.net|azurecontainerapps\.io|windows\.net|gov|gov\.[a-z]{2}|gouv\.fr|bund\.de|europa\.eu|nhs\.uk)$/i;
/** The labels a host name starts with that say nothing about whose it is. */
const HOST_LABELS = new Set(['www', 'mail', 'email', 'web', 'api', 'app', 'apps', 'portal', 'login', 'secure', 'cdn', 'static', 'docs', 'help', 'support', 'intranet', 'extranet', 'my', 'm']);
/** Links a promoted skill may carry: the library's own pages, the card schema, Microsoft's documentation and the reserved example domains. */
const ALLOWED_LINKS = [
  /^https?:\/\/adaptivecards\.io\/schemas\//i,
  /^https?:\/\/(github\.com|raw\.githubusercontent\.com)\/scadam\/cowork-scenario-library\b/i,
  /^https?:\/\/scadam\.github\.io\/cowork-scenario-library\b/i,
  /^https?:\/\/aka\.ms\/cowork-scenario-library\b/i,
  /^https?:\/\/(learn|support|www)\.microsoft\.com\//i,
  /^https?:\/\/www\.w3\.org\//i,
  /^https?:\/\/([a-z0-9-]+\.)*example\.(com|org|net)\b/i,
];
/** The library's own accent and plain black and white: colours that are no one's brand. */
const NEUTRAL_COLOURS = new Set(['#0f6cbd', '#000000', '#ffffff']);
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const LINK = /https?:\/\/[^\s"'<>()\]]+/gi;
const NAMED_ADDRESS = /([\p{L}][\p{L}'’. -]{1,60}?)\s*<\s*([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\s*>/gu;
const OPPORTUNITY = /\b7-[A-Z0-9]{10}\b/;
const HEX = /#[0-9a-f]{6}\b/gi;

const tidy = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').replace(/^[\s"'“”‘’«»()[\],.;:!?-]+|[\s"'“”‘’«»()[\],.;:!?-]+$/g, '').trim();
/** A company's legal ending ("Ltd", "plc", "Group", "GmbH"), which people often leave out when they name it. */
const LEGAL = /[\s,]+(ltd|limited|plc|inc|incorporated|llc|llp|corp|corporation|co|company|group|holdings|gmbh|ag|sa|sas|sarl|nv|bv|pty|pte|kk|oy|ab|asa|spa|srl|bhd)\.?$/i;
/** A name without its legal endings: "Kestrelmoor Freight Ltd" is also "Kestrelmoor Freight". */
const withoutLegal = (name: string) => {
  let n = tidy(name);
  for (let i = 0; i < 3; i++) { const next = n.replace(LEGAL, '').trim(); if (next === n || !next) break; n = next; }
  return n;
};

/**
 * How a name goes on the list: the whole name when it has several words, one of them not generic and at least three letters long (or
 * `always`, for the organisation's own names, whose one-word name is a name too unless it is one of the commonest words, such as "Next");
 * and each of its words that is not generic, at least four letters long (three for the organisation's), and not one of the job's own words.
 * A name that is only whole (a workshop's, or `words: 'none'`) gives no phrase or no words.
 */
type NameRule = { always?: boolean; phrase?: boolean; words?: 'all' | 'none'; job?: ReadonlySet<string> };

/** The terms a name gives, by its rule. */
function nameTerms(name: string, kind: DenyKind, generic: Set<string>, o: NameRule = {}): DenyTerm[] {
  const clean = tidy(name);
  if (!clean) return [];
  const parts = words(clean).filter((w) => !/^\d+$/.test(w));
  const job = o.job ?? new Set<string>();
  const min = kind === 'customer' ? 3 : 4;
  const distinctive = parts.filter((w) => !generic.has(w) && !COMMON_WORDS.has(w) && !job.has(w));
  const out: DenyTerm[] = [];
  // "AP Exceptions" is a generic phrase: an abbreviation of two letters does not make a name of it.
  if (o.phrase !== false && parts.length > 1 && clean.length >= 3 && (o.always || distinctive.some((w) => w.length >= 3))) out.push({ term: clean, kind });
  if (o.always && parts.length === 1 && clean.length >= 2 && !COMMON_WORDS.has(parts[0]!)) out.push({ term: clean, kind });
  if (o.words !== 'none') for (const w of distinctive) if (w.length >= min && /\p{L}/u.test(w)) out.push({ term: w, kind });
  return out;
}

/** The domain's own name (the label before its public suffix): "contoso" in mail.contoso.co.uk; none for a label that names no one. */
function domainName(host: string): string | undefined {
  const labels = host.toLowerCase().split('.').filter(Boolean);
  if (labels.length < 2) return undefined;
  const suffix2 = /^(co|com|org|net|gov|ac|edu|ltd|plc|nhs)$/.test(labels[labels.length - 2]!) && labels[labels.length - 1]!.length === 2;
  const own = labels[labels.length - (suffix2 ? 3 : 2)];
  return own && !HOST_LABELS.has(own) ? own : undefined;
}

/** A term that is a link, a path, a host or an address: only ever matched whole. */
const isAddress = (term: string) => /[/@:]|\.[a-z]{2,}\b/i.test(term);
/** A file's name ("ap-exception-rules.md"), as against a host name or an address. */
const FILE_NAME = /^[^\s/\\@:]+\.(md|txt|csv|tsv|xlsx|xlsm|xls|docx|doc|pptx|ppt|pdf|json|html?|png|jpe?g|gif|svg|zip|py|js|ts|xml|ya?ml|msg|eml)$/i;
/** Whether a file's name says whose it is: one of its words, without the extension, is three letters or more and not generic. */
const namesSomeone = (file: string, generic: Set<string>, job: ReadonlySet<string>) =>
  words(file.replace(/\.[a-z0-9]+$/i, '')).some((w) => w.length >= 3 && /\p{L}/u.test(w) && !/^q\d$/.test(w) && !generic.has(w) && !COMMON_WORDS.has(w) && !job.has(w));

/**
 * The deny-list for a workshop's skill, from what the Studio holds about it. `names` are the words of the generic vocabulary that are
 * only ever names ("Priya", "Aaron"): a person called so is still denied by their first name, though the library uses it too.
 */
export function buildDenyList(source: DenySource, generic: Set<string>, names: ReadonlySet<string> = new Set()): DenyList {
  const terms: DenyTerm[] = [];
  const add = (list: DenyTerm[]) => terms.push(...list);
  const personal = names.size ? new Set([...generic].filter((w) => !names.has(w))) : generic;
  // The words of the skill's own job (its name and title) describe the work, not the organisation: a model that lists them is not followed.
  const job = new Set((source.job ?? []).flatMap((j) => words(j)));
  const customers = [source.customer, ...(source.otherNames ?? [])];
  for (const n of customers) add(nameTerms(n, 'customer', personal, { always: true }));
  for (const n of customers) if (withoutLegal(n) !== tidy(n)) add(nameTerms(withoutLegal(n), 'customer', personal, { always: true }));
  const own = new Set(customers.flatMap((n) => words(n)));
  const jobOnly = new Set([...job].filter((w) => !own.has(w)));
  for (const n of [source.workshop, source.process, source.businessUnit]) if (n) add(nameTerms(n, 'workshop', generic, { phrase: false, job: jobOnly }));
  for (const p of source.people ?? []) add(nameTerms(p, 'person', personal, { job: jobOnly }));
  for (const n of source.named ?? []) {
    const term = tidy(n.term);
    const vocab = n.kind === 'person' ? personal : generic;
    if (!term || words(term).every((w) => jobOnly.has(w) || vocab.has(w))) continue;
    if (n.kind === 'person') add(nameTerms(term, 'person', personal, { job: jobOnly }));
    // A file the source used ("ap-working-calendar.xlsx") goes on the list only when its name says whose it is.
    else if (FILE_NAME.test(term)) { if (namesSomeone(term, generic, jobOnly)) terms.push({ term, kind: n.kind }); }
    else if (n.kind === 'code' || isAddress(term)) { if (term.length >= 3) terms.push({ term, kind: n.kind }); }
    else add(nameTerms(term, n.kind, generic, { job: jobOnly }));
  }
  const a = source.account ?? {};
  for (const id of [a.msxAccountId, a.engagementHubId, ...(a.opportunityNumbers ?? [])]) if (id?.trim()) terms.push({ term: id.trim(), kind: 'account' });
  for (const s of source.servers ?? []) {
    if (s.token?.trim()) terms.push({ term: s.token.trim(), kind: 'server' });
    if (s.url?.trim()) {
      terms.push({ term: s.url.trim(), kind: 'server' });
      try { const host = new URL(s.url).hostname; if (!PUBLIC_DOMAINS.test(host)) terms.push({ term: host, kind: 'host' }); } catch { /* not a link */ }
    }
  }
  for (const f of source.files ?? []) {
    const base = f.split('/').pop() ?? f;
    if (base.length >= 3) terms.push({ term: base, kind: 'file' });
    add(nameTerms(base.replace(/\.[a-z0-9]+$/i, '').replace(/[-_.]+/g, ' '), 'file', generic, { phrase: false, job: jobOnly }));
  }
  for (const text of source.texts ?? []) {
    for (const m of text.matchAll(NAMED_ADDRESS)) add(nameTerms(m[1]!, 'person', personal, { job: jobOnly }));
    for (const m of text.matchAll(EMAIL)) {
      const address = m[0];
      const [local, host] = [address.slice(0, address.lastIndexOf('@')), address.slice(address.lastIndexOf('@') + 1)];
      // An address at a reserved example domain is made up, but the person it names may not be.
      if (!/(^|\.)example(\.(com|org|net))?$/i.test(host)) terms.push({ term: address, kind: 'email' });
      const parts = local.split(/[._-]+/).filter((p) => /^[\p{L}]{2,}$/u.test(p));
      if (parts.length >= 2) add(nameTerms(parts.join(' '), 'person', personal, { job: jobOnly }));
      if (!PUBLIC_DOMAINS.test(host)) {
        terms.push({ term: host, kind: 'domain' });
        const own = domainName(host);
        if (own) add(nameTerms(own.replace(/-/g, ' '), 'domain', generic, { job: jobOnly }));
      }
    }
    for (const m of text.matchAll(LINK)) {
      let host = '';
      try { host = new URL(m[0]).hostname; } catch { continue; }
      if (!host || PUBLIC_DOMAINS.test(host) || /^(localhost|127\.|\d+\.\d+\.\d+\.\d+$)/.test(host)) {
        // A tenant's SharePoint or Teams address names the tenant in its first label.
        const tenant = /^([a-z0-9-]+)(?:-my)?\.sharepoint\.com$/i.exec(host)?.[1];
        if (tenant) { terms.push({ term: `${tenant}.sharepoint.com`, kind: 'host' }); add(nameTerms(tenant.replace(/-/g, ' '), 'host', generic, { job: jobOnly })); }
        continue;
      }
      terms.push({ term: host, kind: 'host' });
      const own = domainName(host);
      if (own) add(nameTerms(own.replace(/-/g, ' '), 'host', generic, { job: jobOnly }));
    }
  }
  const digits = source.tpid && Number.isSafeInteger(source.tpid) && source.tpid > 0 ? [String(source.tpid)] : [];
  const colours = [...new Set((source.colours ?? []).map((c) => c.trim().toLowerCase()).filter((c) => /^#[0-9a-f]{6}$/.test(c) && !NEUTRAL_COLOURS.has(c)))];
  // One entry for each term, whatever its case; the more specific kind (the organisation before a word of a host) is kept.
  const seen = new Map<string, DenyTerm>();
  for (const t of terms) { const key = t.term.toLowerCase(); if (!seen.has(key)) seen.set(key, t); }
  return { terms: [...seen.values()], digits, colours };
}

/**
 * One deny-list from the lists of a group's skills, each made from its own workshop: every term, identifier and colour of each, once.
 * The organisations' names come first, so that every organisation of the group leads the list the author is shown; a term on two lists keeps
 * the kind it has on the first, an organisation's name before anything else.
 */
export function mergeDenyLists(lists: DenyList[]): DenyList {
  const all = lists.flatMap((l) => l.terms);
  const seen = new Map<string, DenyTerm>();
  for (const t of [...all.filter((x) => x.kind === 'customer'), ...all.filter((x) => x.kind !== 'customer')]) {
    const key = t.term.toLowerCase();
    if (!seen.has(key)) seen.set(key, t);
  }
  return { terms: [...seen.values()], digits: [...new Set(lists.flatMap((l) => l.digits))], colours: [...new Set(lists.flatMap((l) => l.colours))] };
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A term as a pattern: words separated by any spaces, hyphens, underscores or dots, so "Adventure Works" also finds "adventure-works". */
const termPattern = (term: string) => term.split(/[\s_.-]+/).filter(Boolean).map(escape).join('[\\s_.\\-]*');

/** The patterns that find the list's terms, longest first, so a name is reported before a word of it. */
function termMatchers(list: DenyList): { re: RegExp; kinds: Map<string, DenyKind> } | undefined {
  const sorted = [...list.terms].sort((a, b) => b.term.length - a.term.length);
  if (!sorted.length) return undefined;
  const kinds = new Map<string, DenyKind>();
  for (const t of sorted) if (!kinds.has(joined(t.term))) kinds.set(joined(t.term), t.kind);
  return { re: new RegExp(`(?<![\\p{L}\\p{N}_])(?:${sorted.map((t) => termPattern(t.term)).join('|')})(?![\\p{L}\\p{N}_])`, 'giu'), kinds };
}
/** A term or a match with its separators taken out, in lower case: "Kestrelmoor-Freight" and "kestrelmoor freight" are the same. */
const joined = (s: string) => s.toLowerCase().replace(/[\s_.-]+/g, '');

/** A pattern for an identifier's digits however they are grouped ("1234567", "1 234 567", "1,234,567"), as a whole number. */
const digitPattern = (digits: string) => new RegExp(`(?<![\\d])${digits.split('').map(escape).join('[\\s,.\\u00A0\\u202F\']?')}(?![\\d])`, 'g');

const around = (line: string, at: number, length: number) => {
  const from = Math.max(0, at - 50);
  const to = Math.min(line.length, at + length + 50);
  return `${from > 0 ? '…' : ''}${line.slice(from, to).trim()}${to < line.length ? '…' : ''}`;
};

const blank = (s: string) => s.replace(/[^\n]/g, ' ');
/**
 * A page's markup with its style sheets, style attributes and code blanked, their line breaks and lengths kept, for the names and the
 * identifiers: a page's CSS and code are the kit's or the movie's own (its fonts include "-apple-system"), and whatever a model gave
 * them is in the package, which is read in full. A script that holds data (text/plain, JSON) is read like the page. Colours, links and
 * addresses are still looked for in the whole markup.
 */
const withoutCode = (html: string) => html
  .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi, (_, open: string, css: string, close: string) => open + blank(css) + close)
  .replace(/(<script\b([^>]*)>)([\s\S]*?)(<\/script\s*>)/gi, (all: string, open: string, attrs: string, code: string, close: string) =>
    (/\btype\s*=\s*["']?(text\/plain|application\/(ld\+)?json)\b/i.test(attrs) ? all : open + blank(code) + close))
  .replace(/(\s(?:style|font-family)\s*=\s*)("[^"]*"|'[^']*')/gi, (_, name: string, value: string) => name + blank(value));

/**
 * Everything on the list, and every email address, link and telephone number the library would not carry, in the files given, by
 * line. Each match is reported once a file; the report stops at 200 findings.
 */
export function scan(files: ScanFile[], list: DenyList): Finding[] {
  const found: Finding[] = [];
  const seen = new Set<string>();
  const matchers = termMatchers(list);
  const digits = list.digits.map(digitPattern);
  const colours = new Set(list.colours);
  const push = (f: Finding) => {
    // One finding for each text a file holds, whichever rule found it first.
    const key = `${f.file}\u0000${f.match.toLowerCase()}`;
    if (seen.has(key) || found.length >= 200) return;
    seen.add(key);
    found.push(f);
  };
  for (const file of files) {
    const lines = file.text.split(/\r?\n/);
    const named = file.markup ? withoutCode(file.text).split(/\r?\n/) : lines;
    lines.forEach((line, i) => {
      if (!line.trim()) return;
      const at = (kind: Finding['kind'], match: string, index: number) => push({ file: file.path, kind, match, line: i + 1, context: around(line, index, match.length) });
      const text = named[i] ?? line;
      if (matchers) {
        for (const m of text.matchAll(matchers.re)) at(matchers.kinds.get(joined(m[0])) ?? 'code', m[0], m.index!);
      }
      for (const re of digits) for (const m of text.matchAll(re)) at('account', m[0], m.index!);
      if (OPPORTUNITY.test(line)) { const m = OPPORTUNITY.exec(line)!; at('identifier', m[0], m.index); }
      for (const m of line.matchAll(EMAIL)) {
        if (/@([a-z0-9-]+\.)*example\.(com|org|net)$/i.test(m[0])) continue;
        at('email', m[0], m.index!);
      }
      for (const m of line.matchAll(LINK)) if (!ALLOWED_LINKS.some((re) => re.test(m[0]))) at('url', m[0], m.index!);
      for (const m of line.matchAll(HEX)) if (colours.has(m[0].toLowerCase())) at('colour', m[0], m.index!);
      if (file.markup) return;
      const plain = withoutGuids(withoutUrls(line));
      if (hasPhone(plain)) at('phone', line.trim().slice(0, 60), 0);
    });
  }
  return found;
}

/** The findings as the author model reads them, to fix: where each is, what it is and the text around it. */
export function formatFindings(findings: Finding[]): string {
  return findings.map((f) => `- ${f.file}:${f.line} — ${f.kind} "${f.match}" in: ${f.context}`).join('\n');
}
