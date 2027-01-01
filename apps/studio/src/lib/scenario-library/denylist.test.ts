/** Tests for lib/scenario-library/denylist: gate 1's deny-list, made from what the Studio holds about a workshop, its scan, and a group's lists merged into one. */
import { describe, expect, it } from 'vitest';
import { buildDenyList, mergeDenyLists, scan, vocabulary, type DenyList } from './denylist';

const generic = vocabulary(['The skill works through the supplier invoice exceptions for the Finance Director and accounts payable at Contoso Logistics, a freight forwarder, every week.']);
const list = (): DenyList => buildDenyList({
  customer: 'Kestrelmoor Freight Ltd',
  otherNames: ['Kestrelmoor Logistics'],
  tpid: 1234567,
  account: { msxAccountId: 'acc-77f1', opportunityNumbers: ['7-3XKQ81B2ZA'] },
  workshop: 'Quillstone invoice exceptions',
  process: 'Supplier invoice exceptions',
  people: ['Priya Okonkwo'],
  named: [{ term: 'Project Harrowgate', kind: 'project' }, { term: 'Finance Director', kind: 'code' }],
  texts: ['From: Tomasz Weller <tomasz.weller@kestrelmoor.co.uk>\nSee https://erp.kestrelmoor.co.uk/queue and https://kestrelmoor.sharepoint.com/sites/ap'],
  servers: [{ url: 'https://studio.example/mcp/tok_9f2kq7zv1x', token: 'tok_9f2kq7zv1x' }],
  colours: ['#7A1F5C', '#0F6CBD'],
  files: ['assets/kestrelmoor-logo.png'],
}, generic);

const found = (text: string, l = list()) => scan([{ path: 'SKILL.md', text }], l).map((f) => `${f.kind}:${f.match}`);

describe('the deny-list', () => {
  it('holds the organisation\'s names and distinctive words, never the generic ones', () => {
    const terms = list().terms.map((t) => t.term.toLowerCase());
    expect(terms).toEqual(expect.arrayContaining(['kestrelmoor freight ltd', 'kestrelmoor freight', 'kestrelmoor', 'kestrelmoor logistics', 'quillstone', 'priya okonkwo', 'okonkwo', 'project harrowgate', 'harrowgate']));
    expect(terms).toEqual(expect.arrayContaining(['tomasz weller', 'tomasz.weller@kestrelmoor.co.uk', 'kestrelmoor.co.uk', 'erp.kestrelmoor.co.uk', 'tok_9f2kq7zv1x', 'kestrelmoor-logo.png']));
    // Generic words, from the workshop's name or a role, never go on the list alone.
    for (const word of ['freight', 'supplier', 'invoice', 'exceptions', 'works', 'finance director', 'director', 'ltd']) expect(terms).not.toContain(word);
    expect(list().digits).toEqual(['1234567']);
    expect(list().colours).toEqual(['#7a1f5c']);
  });

  it('finds every kind of thing that identifies the organisation, by whole word and in any case', () => {
    expect(found('Ask KESTRELMOOR about it.')).toEqual(['customer:KESTRELMOOR']);
    expect(found('The kestrelmoor-freight queue and KestrelmoorFreight files.')).toEqual(['customer:kestrelmoor-freight', 'customer:KestrelmoorFreight']);
    expect(found('Priya and Okonkwo agreed.')).toEqual(['person:Priya', 'person:Okonkwo']);
    expect(found('Account 1,234,567 and 1 234 567, but not 11234567.')).toEqual(['account:1,234,567', 'account:1 234 567']);
    expect(found('Opportunity 7-3XKQ81B2ZA.')).toEqual(['account:7-3XKQ81B2ZA']);
    expect(found('Mail finance@contoso.com or call +44 20 7946 0958.')).toEqual(['email:finance@contoso.com', 'phone:Mail finance@contoso.com or call +44 20 7946 0958.']);
    expect(found('Open https://intranet.contoso.com/ap.')).toEqual(['url:https://intranet.contoso.com/ap.']);
    expect(found('Fill #7A1F5C and the library blue #0F6CBD.')).toEqual(['colour:#7A1F5C']);
    expect(found('Server tok_9f2kq7zv1x.')).toEqual(['server:tok_9f2kq7zv1x']);
  });

  it('passes the words, links and addresses the library uses', () => {
    expect(found('The skill works through supplier invoice exceptions for the Finance Director.')).toEqual([]);
    expect(found('A freight forwarder at Contoso Logistics. Adventurous Kestrel.')).toEqual([]);
    expect(found('From: Accounts payable <accounts.payable@example.com>, card http://adaptivecards.io/schemas/adaptive-card.json, https://github.com/scadam/cowork-scenario-library and https://learn.microsoft.com/copilot.')).toEqual([]);
    expect(found('Total 26,780 on 2026-11-04, invoice INV-2026-104455.')).toEqual([]);
  });

  it('takes from a model\'s list only names: never the job\'s own words, a code\'s parts or a common word inside a name', () => {
    const l = buildDenyList({
      customer: 'Adventure Works',
      job: ['resolve-supplier-invoice-exceptions', 'Resolve supplier invoice exceptions'],
      named: [
        { term: 'resolve-supplier-invoice-exceptions', kind: 'project' }, { term: 'Dell Technologies UK', kind: 'organisation' }, { term: 'Tom Wilder', kind: 'person' },
        { term: 'INV-TD-88213', kind: 'code' }, { term: 'ESS MCP Coupa simulator', kind: 'system' }, { term: 'https://coupa-simulator.bluesky.example.io/mcp', kind: 'system' },
        { term: 'Leeds store hub', kind: 'place' }, { term: 'AP Exceptions', kind: 'organisation' }, { term: 'ap-invoice-exceptions.xlsx', kind: 'code' },
        { term: 'harrowgate-queue-2026-09.csv', kind: 'code' },
      ],
      texts: ['See https://www.gov.uk/vat and https://json-schema.org/draft/2020-12/schema and https://adventureworks.sharepoint.com/sites/Finance'],
    }, generic);
    const terms = l.terms.map((t) => t.term.toLowerCase());
    expect(terms).toEqual(expect.arrayContaining(['dell technologies uk', 'dell', 'tom wilder', 'wilder', 'inv-td-88213', 'ess mcp coupa simulator',
      'https://coupa-simulator.bluesky.example.io/mcp', 'leeds store hub', 'leeds', 'adventureworks.sharepoint.com', 'adventureworks', 'harrowgate-queue-2026-09.csv']));
    for (const word of ['resolve', 'resolve-supplier-invoice-exceptions', 'technologies', 'tom', 'inv', 'ess', 'simulator', 'hub', 'www', 'gov', 'json', 'www.gov.uk', 'ap exceptions', 'ap-invoice-exceptions.xlsx']) expect(terms).not.toContain(word);
    expect(found('Help me resolve supplier invoice exceptions with Dell kit at Leeds.', l)).toEqual(['organisation:Dell', 'place:Leeds']);
  });

  it('denies a person by a first name the library\'s skills also use, which its vocabulary knows only as a name', () => {
    const vocab = vocabulary(['Priya at Contoso Logistics approves the pack.']);
    const source = { customer: 'Kestrelmoor Freight', people: ['Priya Okonkwo'] };
    expect(buildDenyList(source, vocab).terms.map((t) => t.term)).not.toContain('priya');
    expect(buildDenyList(source, vocab, new Set(['priya'])).terms.map((t) => t.term)).toEqual(expect.arrayContaining(['Priya Okonkwo', 'priya', 'okonkwo']));
  });

  it('reports where each finding is, with the text around it, once a file', () => {
    const findings = scan([{ path: 'references/rules.md', text: 'One.\nKestrelmoor\'s rules apply. Kestrelmoor again.' }, { path: 'page.html', text: '<p style="color:#7a1f5c">+44 20 7946 0958</p>', markup: true }], list());
    expect(findings).toEqual([
      { file: 'references/rules.md', kind: 'customer', match: 'Kestrelmoor', line: 2, context: 'Kestrelmoor\'s rules apply. Kestrelmoor again.' },
      { file: 'page.html', kind: 'colour', match: '#7a1f5c', line: 1, context: '<p style="color:#7a1f5c">+44 20 7946 0958</p>' },
    ]);
  });

  it('does not read a page\'s CSS or code for names, only for colours, but reads the data it carries', () => {
    const l = buildDenyList({ customer: 'Adventure Works', named: [{ term: 'Apple Business Reseller UK', kind: 'organisation' }], colours: ['#7A1F5C'] }, generic);
    const page = '<style>\nbody{font-family:"Segoe UI",-apple-system,sans-serif;\ncolor:#7a1f5c}\n</style>\n<p style="font-family:-apple-system">Apple</p>';
    const code = '<script>const apple = "#7a1f5c";</script>\n<script type="text/plain"><p>Apple</p></script>';
    expect(scan([{ path: 'page.html', text: page, markup: true }, { path: 'movie.html', text: code, markup: true }], l).map((f) => `${f.file}:${f.line}:${f.kind}:${f.match}`))
      .toEqual(['page.html:3:colour:#7a1f5c', 'page.html:5:organisation:Apple', 'movie.html:1:colour:#7a1f5c', 'movie.html:2:organisation:Apple']);
  });

  it('merges a group\'s lists into one: every organisation first, then every other term, identifier and colour, each once', () => {
    const other = buildDenyList({
      customer: 'Quillstone Retail', tpid: 7654321, people: ['Ola Brennan', 'Tomasz Weller'], colours: ['#7A1F5C', '#12A4D9'],
      texts: ['See https://ap.quillstone.co.uk/queue'],
    }, generic);
    const merged = mergeDenyLists([list(), other]);
    const terms = merged.terms.map((t) => t.term.toLowerCase());
    expect(terms).toEqual(expect.arrayContaining(['kestrelmoor freight ltd', 'kestrelmoor', 'priya okonkwo', 'project harrowgate', 'quillstone retail', 'quillstone', 'ola brennan', 'brennan', 'tomasz weller', 'ap.quillstone.co.uk']));
    expect(new Set(terms).size).toBe(terms.length);
    const customers = merged.terms.findIndex((t) => t.kind !== 'customer');
    expect(merged.terms.slice(0, customers).map((t) => t.term.toLowerCase())).toEqual(expect.arrayContaining(['kestrelmoor', 'kestrelmoor logistics', 'quillstone retail']));
    expect(merged.terms.slice(customers).some((t) => t.kind === 'customer')).toBe(false);
    // "Quillstone" names the first skill's workshop and the second skill's organisation: it is denied as an organisation.
    expect(merged.terms.find((t) => t.term.toLowerCase() === 'quillstone')?.kind).toBe('customer');
    expect(merged.digits).toEqual(['1234567', '7654321']);
    expect(merged.colours).toEqual(['#7a1f5c', '#12a4d9']);
    expect(found('Kestrelmoor and Quillstone asked Brennan and Priya.', merged)).toEqual(['customer:Kestrelmoor', 'customer:Quillstone', 'person:Brennan', 'person:Priya']);
    expect(found('Account 7 654 321.', merged)).toEqual(['account:7 654 321']);
    // One skill's list merged alone is the same list.
    expect(mergeDenyLists([list()])).toEqual(list());
  });
});
