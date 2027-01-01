import type { Sector, Theme } from './types';

/**
 * Organisation names: one key for an organisation however it was typed, and the signs of a made-up one. A sign that is certain
 * decides; one that only suggests is left for a model (or the owner) to settle.
 */

/** Legal and group words dropped from the end of a name, so "Larkfield Group plc" and "Larkfield" are one organisation. */
const TRAILING = new Set(['ltd', 'limited', 'plc', 'inc', 'incorporated', 'llc', 'llp', 'lp', 'gmbh', 'ag', 'sa', 'sas', 'sarl', 'nv', 'bv', 'spa', 'srl', 'oy', 'corp', 'corporation', 'co', 'company', 'group', 'holding', 'holdings', 'international', 'intl']);

/** The words of a name in lower case, without accents or punctuation. */
function wordsOf(name: string): string[] {
  return name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
}

/** One key for an organisation however its name was typed: "Larkfield Group plc" and "Larkfield" are both "larkfield". */
export function nameKey(name: string): string {
  const words = wordsOf(name);
  if (words[0] === 'the' && words.length > 1) words.shift();
  while (words.length > 1 && TRAILING.has(words[words.length - 1])) words.pop();
  return words.join(' ') || name.trim().toLowerCase();
}

/** Company names from Microsoft's sample data: a name that contains one is made up. */
const MADE_UP_WITHIN = [
  'contoso', 'fabrikam', 'adventure works', 'adventureworks', 'northwind traders', 'tailwind traders', 'woodgrove', 'wide world importers', 'litware', 'proseware',
  'alpine ski house', 'lamna healthcare', 'trey research', 'coho winery', 'coho vineyard', 'wingtip toys', "margie's travel", 'lucerne publishing', 'blue yonder airlines',
  'fourth coffee', 'relecloud', 'vanarsdel', 'southridge video', 'humongous insurance', 'tailspin toys', 'city power & light', 'a. datum', 'adatum', 'bellows college',
  'consolidated messenger', 'graphic design institute', 'school of fine art', 'best for you organics',
].map(nameKey);

/** Cartoon and placeholder companies: only a name that is exactly one of them (a real firm may share the first word). */
const MADE_UP_EXACT = new Set([
  'acme', 'globex', 'initech', 'umbrella', 'hooli', 'pied piper', 'stark industries', 'wayne enterprises', 'cyberdyne', 'soylent', 'wonka', 'vandelay industries',
  'dunder mifflin', 'sterling cooper', 'oscorp', 'aperture science', 'tyrell', 'massive dynamic', 'weyland yutani', 'spacely sprockets', 'virtucon', 'planet express', 'buy n large',
].map(nameKey));

/** A placeholder name is made only of these ("Test customer", "Demo company 2", "Client A") and has at least one of the core words. */
const FILLER = new Set(['my', 'new', 'the', 'a', 'an', 'of', 'one', 'two', 'three', 'x', 'y', 'z']);
const CORE = new Set([
  'test', 'testing', 'tester', 'demo', 'demos', 'sample', 'samples', 'example', 'dummy', 'fake', 'fictional', 'fictitious', 'placeholder', 'lorem', 'ipsum', 'asdf', 'qwerty',
  'foo', 'bar', 'foobar', 'untitled', 'tbd', 'xyz', 'customer', 'client', 'company', 'org', 'organisation', 'organization', 'account', 'prospect',
]);
/** Words that make a longer name suspect (but not decided): "Test Valley Borough Council" may be real. */
const HINT = new Set(['test', 'testing', 'tester', 'demo', 'demos', 'sample', 'samples', 'example', 'dummy', 'fake', 'fictional', 'fictitious', 'placeholder', 'lorem', 'ipsum', 'asdf', 'qwerty', 'foobar', 'untitled', 'tbd']);

/** What a name alone says of an organisation: made up for certain (a fictional company or a placeholder), a hint (a test word), or nothing. */
export type NameSignal =
  | { kind: 'demo'; reason: 'fictional' | 'placeholder' }
  | { kind: 'hint'; word: string }
  | null;

/** The signs in a name: "Contoso Bank" is fictional and "Test customer" a placeholder; "Test Valley Borough Council" is only a hint. */
export function nameSignal(name: string): NameSignal {
  const words = wordsOf(name);
  if (!words.length) return { kind: 'demo', reason: 'placeholder' };
  const key = nameKey(name);
  if (MADE_UP_EXACT.has(key) || MADE_UP_WITHIN.some((m) => ` ${key} `.includes(` ${m} `))) return { kind: 'demo', reason: 'fictional' };
  if (words.every((w) => CORE.has(w) || FILLER.has(w) || /^[a-z0-9]{1,2}$/.test(w)) && words.some((w) => CORE.has(w))) return { kind: 'demo', reason: 'placeholder' };
  const word = words.find((w) => HINT.has(w));
  return word ? { kind: 'hint', word } : null;
}

// ---------------------------------------------------------------------------------------------------------------
// A sector and a kind of work, from the words of the case and the process, for work no model has sorted yet

const SECTOR_WORDS: [Sector, RegExp][] = [
  ['Insurance', /insur|assurance|reinsur|underwrit|seguros|versicherung|assicura/i],
  ['Financial services', /\bbank|banking|banque|banca|banco|financ|wealth|asset manage|capital market|payment|fintech|lending|mortgage|brokerage|investment|treasury/i],
  ['Healthcare & life sciences', /health|hospital|pharma|medic|clinic|biotech|life science|santé|salud|gesundheit|sanit/i],
  ['Public sector & defence', /government|public sector|council|ministry|municipal|defen[cs]e|police|\bNHS\b|federal|state agency|armed forces|secteur public/i],
  ['Energy & utilities', /energy|utilit|\boil\b|\bgas\b|electric|renewable|\bwater\b|énergie|energía|energie|energia/i],
  ['Telecoms & media', /telecom|telco|mobile operator|broadband|\bmedia\b|broadcast|publishing|entertainment|streaming/i],
  ['Technology & software', /software|saas|technology|\bit services|cyber|semiconductor/i],
  ['Retail & consumer', /retail|e-?commerce|consumer|grocery|supermarket|fashion|apparel|\bfood|beverage|restaurant|hospitality|leisure|travel|\bcycle|\bbike|commerce|handel|comercio|commercio/i],
  ['Manufacturing & industrial', /manufactur|industrial|automotive|aerospace|chemical|engineering|construction|machinery|\bsteel|fabricat|industri/i],
  ['Transport & logistics', /transport|logistic|shipping|freight|airline|aviation|\brail|postal|parcel|delivery|supply chain|courier/i],
  ['Education & research', /educat|universit|\bschool|college|research institute|academic/i],
  ['Professional services', /consult|professional service|legal|law firm|accounting|audit firm|advisory|\bagency|outsourc/i],
];

/** The sector the words of an industry suggest: "UK retail banking" is Financial services; none when no words match. */
export function sectorOf(text: string | undefined): Sector | undefined {
  const t = (text ?? '').trim();
  if (!t) return undefined;
  return SECTOR_WORDS.find(([, re]) => re.test(t))?.[0];
}

const THEME_WORDS: [Theme, RegExp][] = [
  ['Bids, tenders & proposals', /tender|\brfp\b|\brfi\b|\brfq\b|\bbids?\b|proposal|ddq|questionnaire|pitch|licitaci|ausschreibung|appel d'offre/i],
  ['Executive, board & governance', /\bboard|committee|executive|governance|steering|investor|annual report|decision brief|leadership|conseil d'admin|vorstand|consejo/i],
  ['Contracts & legal', /contract|\blegal|clause|\bnda\b|counsel|litigation|\blease|redline|\bmatters?\b|contrat|vertrag|contrato/i],
  ['Risk, compliance & audit', /\brisk|compliance|\bkyc\b|\baml\b|sanction|regulat|\baudit|\bpolic(y|ies)|\bcontrols?\b|fraud|due diligence|privacy|gdpr|incident|conformit|riesgo|rischio/i],
  ['Finance, accounting & reporting', /financ|accounting|invoice|payable|receivable|reconcil|ledger|month.?end|\bclose\b|budget|forecast|\btax\b|expense|billing|reporting|rechnung|factur|fattur/i],
  ['Procurement & supply chain', /procure|purchas|supplier|vendor|sourcing|supply chain|inventory|logistic|warehouse|fulfil|\bachat|einkauf|compras|acquisti/i],
  ['Sales & account management', /\bsales\b|account plan|opportunit|pipeline|\bquotes?\b|renewal|\bcrm\b|\blead\b|prospect|seller|customer success|\bvente|vertrieb|\bventas|vendite/i],
  ['Customer service & operations', /customer service|support|ticket|complaint|contact cent|helpdesk|help desk|case management|service request|\bclaims?\b|\borders?\b|recovery|dispatch|service client|kundenservice|atenci/i],
  ['HR & people', /\bhr\b|human resources|recruit|talent|onboarding|employee|payroll|hiring|candidate|learning|personnel|ressources humaines|recursos humanos/i],
  ['IT & engineering', /\bit service|devops|software|engineering|\breleases?\b|infrastructure|security operations|\bsoc\b|\bcloud|change request|code review/i],
  ['Marketing & communications', /marketing|campaign|content|communications?|\bcomms\b|\bbrand|\bpress\b|social media|newsletter|\bpr\b/i],
  ['Research & analysis', /research|analysis|analyst|insight|\bstudy|literature|market intelligence|recherche|forschung|investigaci/i],
];

/** The kind of work the words of a process suggest: "Supplier onboarding" is Procurement & supply chain; none when no words match. */
export function themeOf(...texts: (string | undefined)[]): Theme | undefined {
  const t = texts.filter(Boolean).join(' · ');
  if (!t.trim()) return undefined;
  return THEME_WORDS.find(([, re]) => re.test(t))?.[0];
}

/**
 * Whether the "usual full name" a model gave is plausibly the same organisation as the name that was typed: one contains the
 * other, as "Larkfield Group" contains "Larkfield". A wrong guess ("No-Li Brewhouse" for "Northern Lights Brewery") cannot rename an organisation.
 */
export function sameOrganisation(typed: string, usual: string): boolean {
  const a = nameKey(typed), b = nameKey(usual);
  if (!a || !b) return false;
  return a === b || ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `);
}
