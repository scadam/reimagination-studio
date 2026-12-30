import { movement } from '../case/explain';
import { welcomeCard, type WelcomeOutput } from '../forge/cards';
import { PACK_MODEL, SAMPLE_FILES, WELCOME_CARD } from '../forge/check';
import { kitFiles, KIT_PATHS } from '../forge/kit';
import { tFor } from '../i18n/catalogs';
import type { DemoBlock, DemoDocument, DemoKit, DemoSheet, SkillFile } from '../model';
import type { SampleWorkshop } from './index';

type Skill = SampleWorkshop['skills'][number];

/** The tasks group the numbered procedures already in these five SKILL.md files. */
function task(procedure: string, step: string, check: string, result: 'Pass' | 'Warning' | 'Fail', read: string[], found: string, did: string, left: string) {
  return { procedure, step, check, result, read, found, did, left };
}

const column = (key: string, label: string, type = 'text') => ({ key, label, type });
const money = (key: string, label: string, formula?: string) => ({ ...column(key, label, 'money'), decimals: 2, formula });
const section = (heading: string, ...paragraphs: string[]) => ({ heading, paragraphs });
const tile = (label: string, value: string, note: string, tone = 'neutral') => ({ label, value, note, tone });
const pounds = (value: number) => value.toLocaleString('en-GB', { currency: 'GBP', style: 'currency', minimumFractionDigits: 2 });
const file = (kind: WelcomeOutput['kind'], name: string, text: string): WelcomeOutput => ({ kind, name, text });
const records = (sheet: DemoSheet) => sheet.rows.map((row) => Object.fromEntries(sheet.columns.map((key, i) => [key, row[i]])));

function range(kit: DemoKit, review: boolean) {
  const stem = 'RF 2026-09-17 Commuter bikes Choose autumn activity v1';
  const sheets = kit.documents.find((d) => d.file === 'commuter-options.xlsx')!.sheets!;
  const options = records(sheets.find((s) => s.name === 'Options')!);
  const spend = options.map((r) => Number(r['Known spend subtotal GBP']));
  const draft = {
    title: 'Choose autumn activity', sections: [
      section('Front sheet', 'RF-COM-0917 • Decision • 17 September 2026 • Asha Patel. Imogen Shaw decides subject to stock authority. Finance: not yet reviewed. Store feasibility: to confirm [S2].',
        'Price the subsidy before approval, confirm fitting before launch and agree a stock exit.'),
      section('1. Why now', 'Choose the approach before the 22 September start. Priya needs a cleared paper by noon on 14 September. Otherwise hold for a possible 1 October forum [S2].'),
      section('2. Evidence', 'August customer feedback: “Wants mudguards and rack fitted” [S2]. Both CM500E rows achieved 24.0% from 7 July to 31 August [S1] [S2]. Ben reports a 26.5% plan [S3]. Use the snapshot.'),
      section('3. Options', 'Compare incremental spend ex VAT from 22 September to 16 November. The eight inbound orders total £108,000 separately. No forecast of incremental margin is available [S4].',
        ...options.map((r, i) => `${r.Option}: ${pounds(spend[i])} known spend [S4]. ${r['All-in incremental cost GBP'] === 0 ? 'No extra campaign spend.' : 'Price investment and markdown remain uncosted.'}`),
        'National marketing alone exceeds the remaining £18,000 by £2,000. Weekend overtime at 12 stores is uncosted [S3] [S4].'),
      section('4. Recommendation', 'No recommendation — options for discussion. Asha owns the recommendation.'),
      section('5. Implementation', 'Five stores at 25 bikes plus Cardiff Bay at 15 give a ceiling of 140 weekly until 6 October [S3] [S4]. Tom must confirm fitting. Maya and Product Compliance must clear prices, safety and claims before release [S2].'),
      section('6. Measures', 'Asha and Finance will check contribution, stock and returns at weeks 8 and 12. First agree the missing autumn baseline [S2].'),
    ],
  };
  // The second skill needs a saved paper, not just the commission that started the first skill.
  const saved: DemoDocument = {
    file: `${stem}.docx`, kind: 'docx', title: draft.title, purpose: 'Saved v1 paper for independent review. Do not amend it.',
    blocks: [
      ...draft.sections.flatMap<DemoBlock>(({ heading, paragraphs }) => [
        { kind: 'heading', text: heading }, ...paragraphs.map((text) => ({ kind: 'paragraph' as const, text })),
      ]),
      { kind: 'bullets', items: kit.documents.map((d, i) => `[S${i + 1}] ${d.file}`) },
    ],
  };
  const how = review ? [
    task('1–2', 'Pins the saved paper', 'Which version is under review?', 'Pass', ['S2', 'S5'],
      'Asha’s v1 paper asks for a Decision on 17 September.', 'Read the entire paper without editing it so corrections have a location.', 'Asha confirms the version.'),
    task('3–6', 'Reconciles the figures', 'Can the margins be compared?', 'Warning', ['S1', 'S3', 'S4', 'S5'],
      'The snapshot supports 24.0%. The reported plan is 26.5%.', 'Checked both e-bike rows and retained the 2.5 percentage-point gap rather than averaging.', 'Ben confirms the plan period and cost basis.'),
    task('7–10', 'Proposes exact corrections', 'Are the costs complete?', 'Fail', ['S2', 'S4', 'S5'],
      'F2 remains open. The pilot subtotal excludes subsidy and markdown.', 'Separated mandatory corrections from coaching and unverified pagination.', 'Asha edits the paper. Ben and Priya review the revision.'),
  ] : [
    task('1–4', 'Reads the commission', 'What decision is needed?', 'Pass', ['S2', 'S3'],
      'The chair wants three options for 17 September.', 'Separated the summer trading period from the autumn decision to avoid implying a forecast.', 'Asha owns the recommendation.'),
    task('5–7', 'Compares margins and costs', 'Which margin should the paper use?', 'Warning', ['S1', 'S3', 'S4'],
      'Ben directs use of 24.0% while disclosing the 26.5% plan.', 'Traced both rates to show why the plan is not a like-for-like measure.', 'Ben verifies the plan definitions and all-in costs.'),
    task('8–10', 'Drafts the brief and figure register', 'Can the pilot go ahead?', 'Warning', ['S2', 'S3', 'S4'],
      'The £18,000 pilot subtotal leaves no headroom.', 'Kept fitting and stock authority open because a subtotal is not clearance.', 'Tom confirms fitting. Priya checks authority and the deadline.'),
  ];
  return {
    short: review ? 'review' : 'brief', date: '2026-09-08', category: 'analysis', icon: review ? 'DocumentSearch' : 'DocumentEdit',
    stem: review ? 'Adventure Works - Commuter review - 8 September 2026' : stem, extra: review ? [saved] : [],
    scope: review ? 'the saved v1 commuter brief' : 'the autumn commuter commission', decider: 'Asha Patel',
    sources: 'the brief, commission, snapshot, costing sheets and owner replies', never: 'approve spend, commit stock or table the paper',
    offline: review ? 'Pin the supplied RF v1 paper. Do not treat the commission as the draft.' : 'Use the custodian note and placed orders in this pack, not the smaller historical worked example.',
    how, headline: review ? 'Keep v1 with Asha: 24.0% is supported, but the 26.5% plan basis and full costs remain open [S1] [S3] [S4] [S5].'
      : 'The pilot uses £18,000 before extras and national marketing exceeds budget by £2,000 [S3] [S4].',
    tiles: [tile('Achieved margin', '24.0%', 'Use the snapshot.'), tile('Reported plan', '26.5%', 'Basis unverified.', 'warn'), tile('Difference', '2.5 pp', 'Not a proven error.')],
    files: [file('word', review ? 'Review findings' : 'Decision brief', review ? 'Edits for Asha to consider.' : 'Three choices for the forum.'),
      file('excel', review ? 'Figure checks' : 'Figure register', 'Sources, dates and limits.')],
    register: {
      sheet: review ? 'Figure checks' : 'Figures', title: review ? 'Figure checks for v1' : 'Commuter figure register',
      columns: [column('figure', 'Figure'), column('value', 'Value'), column('period', 'Period'), column('basis', 'Basis'), column('sources', 'Sources', 'cite')],
      rows: [
        ['E-bike margin', '24.0%', '7 Jul to 31 Aug', 'Both CM500E rows, 1 Sep extract', 'S1, S2'],
        ['Season plan', '26.5%', 'Unknown', 'Reported by Ben on 5 Sep', 'S3'],
        ['Pilot', '£18,000', '22 Sep to 16 Nov', '£16,000 media + £2,000 fitting', 'S4'],
        ['National excess', '£2,000', '22 Sep to 16 Nov', '£20,000 marketing less £18,000', 'S3, S4'],
        ['Inbound stock', '£108,000', '14 to 18 Sep', 'Eight orders ex VAT, 8 Sep schedule', 'S4'],
        ['Assembly', '140 bikes/week', '22 Sep until 6 Oct', '5 × 25 + 15 before fitting check', 'S3, S4'],
      ].map(([figure, value, period, basis, sources]) => ({ figure, value, period, basis, sources })),
    },
    chart: { title: 'Known spend before extras', categories: ['Continue', 'Pilot', 'National'], series: [{ name: 'Spend', values: spend }] },
    doc: review ? { title: 'Commuter brief: independent review', sections: [
      section('Must fix • F2, section 3', 'After the pilot subtotal add: “The £18,000 leaves no budget headroom. Bundle subsidy and markdown still need pricing.” Maya supplies the costs for Ben to check [S3] [S4] [S5].'),
      section('Suggested wording • section 2', 'Replace “Use the snapshot” with “Ben’s 5 September instruction sets 24.0% as the working rate. The 26.5% plan is 2.5 percentage points higher. Its period and cost basis are unverified.” [S1] [S3] [S5].'),
      section('Finance checks', 'F1: plan period unverified. F2: all-in comparison missing. F3: snapshot margin used. F4: inbound included, completeness unverified. F5: overspend disclosed. F6: no forecast to assess [S1] [S3] [S4] [S5].'),
      section('Secretariat checks', 'S1: add the qualification route and deadline to the front sheet. S2: Decision matches the body. S3: continue as now has zero extra spend. S4: pagination needs a rendered check. S5: Asha retains the choice. S6: filename follows the standard [S2] [S5].'),
      section('Human decisions and gaps', 'Tom checks fitting capacity. Ben verifies all committed stock. Add: “Above £250,000, route to the Trading Committee. Priya confirms clearance by noon on 14 September or holds the paper.” [S2] [S4].'),
      section('Coaching, not clearance', 'R1: decision title works. R2: explain that delay could move the 22 September start. R3: measures have owners. R4: August feedback is attributed. R5: separate facts from proposals. Ask for another review after editing [S2] [S3] [S5].'),
    ] } : draft,
  };
}

function recovery(kit: DemoKit, decision: boolean) {
  const orders = records(kit.documents.find((d) => d.file === 'morning-orders.csv')!.sheets![0]);
  const rows = orders.map((r) => {
    const id = String(r.order_id);
    const held = id === 'SIM-AW-20103';
    const transport = held ? 40 : 12;
    const priority = 8;
    return {
      id, total: transport + priority, owner: held ? 'Nina Cole' : 'Alex Mercer', next: held ? '08:45' : '08:40',
      store: r.collection_store, promise: r.original_promise,
      transport, priority, evidence: `${held ? 'CQ' : 'TR'}-${id.slice(-5)} + WB-${id.slice(-5)}`,
      status: held ? 'On hold' : 'Awaiting adviser',
    };
  }).filter((r) => !decision || r.id === 'SIM-AW-20103');
  const how = decision ? [
    task('1–4', 'Checks the replacement and promise', 'Can the van meet the build slot?', 'Fail', ['S2', 'S3'],
      'The van misses the workshop window. The courier arrives at 11:00.', 'Checked the exact replacement and the 17:00 Gloucester Docks slot to avoid changing the promise.', 'The workshop lead must confirm the provisional hold.'),
    task('5–7', 'Prices the exception', 'Who can approve the spend?', 'Warning', ['S1', 'S3', 'S4'],
      '£40 courier plus £8 priority exceeds the £35 limit.', 'Used the dated quote, not the £20 handover, to identify the correct decision owner.', 'Nina Cole decides by 08:35.'),
    task('8–12', 'Drafts the approval request', 'Is the change authorised?', 'Warning', ['S1', 'S2', 'S3'],
      'No spend approval or confirmed note exists.', 'Kept the decision separate from the adviser’s final confirmation and manual action.', 'Alex checks again at 08:45 before the quote expires at 09:00.'),
  ] : [
    task('1–4', 'Checks the collection promises', 'What can arrive before the workshop slot?', 'Pass', ['S2', 'S3'],
      'Two vans and one courier can reach the proposed build windows.', 'Compared exact stock, arrival and inspection capacity in original promise order.', 'Alex rechecks versions and availability before any commitment.'),
    task('5', 'Reconciles the cost per order', 'Does the handover match the quotes?', 'Fail', ['S1', 'S3', 'S4'],
      'SIM-AW-20103 costs £48, not £20.', 'Added the £40 courier and £8 priority charge. The £35 limit applies per order.', 'Nina Cole must decide the exception separately.'),
    task('6–12', 'Prepares the adviser handover', 'Has anyone confirmed the batch?', 'Warning', ['S1', 'S2', 'S3'],
      'Two £20 plans await confirmation. Nothing is reserved or booked.', 'Excluded the courier case to keep the adviser’s decision within authority.', 'Alex checks the first two at 08:40 and the held case at 08:45.'),
  ];
  return {
    short: decision ? 'decision' : 'queue', date: '2026-11-17', category: 'operations', icon: decision ? 'Person' : 'TaskListLtr',
    stem: `Adventure Works - ${decision ? 'SIM-AW-20103 approval request' : 'Recovery review'} - 17 November 2026`, extra: [],
    scope: decision ? 'the held SIM-AW-20103 case' : 'three morning collections', decider: decision ? 'Nina Cole' : 'the Customer Hub adviser',
    sources: 'the collection list, recovery guide, quotes and workshop replies', never: 'override safety, change a promise or send a customer message',
    offline: 'Use only the 08:15 GMT file rehearsal, not the separate 15-order simulator. Keep static evidence restrictions and missing fields visible. Proposals are not execution authority. Rehearse only explicitly confirmed steps locally.',
    how, headline: decision ? 'Hold SIM-AW-20103 for Nina Cole: the £48 courier plan exceeds the £35 routine limit [S1] [S3].'
      : 'Two £20 plans await adviser confirmation. Hold SIM-AW-20103 at £48, above the £35 per-order limit [S1] [S3] [S4].',
    tiles: [decision ? tile('Decision by', '08:35', 'Nina Cole.') : tile('Routine plans', '2 × £20', 'Awaiting Alex.'),
      tile('Per-order limit', '£35', 'Not a batch cap.'), tile('On hold', '£48', '£40 courier + £8 priority.', 'warn')],
    files: decision ? [file('word', 'Approval request', 'Costs and manual checklist.')] :
      [file('excel', 'Recovery review', 'Promises, costs and owners.'), file('word', 'Recovery brief', 'Plans and holds for review.')],
    register: {
      sheet: 'Orders', title: decision ? 'Exceptional spend' : 'Morning recovery review',
      columns: [column('id', 'Order'), money('total', 'Total', '{transport}+{priority}'), column('owner', 'Decision owner'), column('status', 'Status', 'status'),
        column('store', 'Collection store'), column('promise', 'Original slot'), money('transport', 'Transport'), money('priority', 'Priority'), column('evidence', 'Quote and slot'), column('next', 'Alex checks')],
      rows,
    },
    chart: { title: 'Cost against routine authority', categories: rows.map((r) => r.id), series: [{ name: 'Cost', values: rows.map((r) => r.total) }, { name: 'Limit', values: rows.map(() => 35) }] },
    doc: { title: decision ? 'Approval request: SIM-AW-20103' : 'Morning recovery brief', sections: [
      decision ? section('Draft to Nina Cole, Duty Trading Manager',
        'Please approve or decline £48 for SIM-AW-20103 by 08:35. The van misses the build window. The £40 courier and £8 priority charge preserve the 17:00 slot, specification and price.',
        'Your delegated limit is £120. The courier quote expires at 09:00. No reservation or booking has been made.')
        : section('For Alex to confirm by 08:25', ...rows.slice(0, 2).map((r) => `${r.id} to ${r.store}: £12 van plus £8 priority. Check ${r.evidence} before the 08:40 cut-off [S2] [S3].`)),
      section('Hold the courier case', 'The handover uses the wrong £20 cost. CQ-20103 and WB-20103 give £48. Nina’s approval is pending. Alex checks at 08:45 [S1] [S3] [S4].'),
      section('Before acting', 'Refresh stock, slot and quote. Confirm the exact plan separately. Reserve before transport, then confirm the workshop hold against the frame. Exceptional changes are manual [S1] [S3].',
        'The technician signs the frame-linked inspection. The workshop lead authorises release. Do not tell the customer the bicycle is ready [S1].'),
    ] },
  };
}

function invoices(kit: DemoKit) {
  const evidence = kit.documents.find((d) => d.file === 'invoice-evidence.xlsx')!.sheets!;
  const source = records(evidence.find((s) => s.name === 'Invoice evidence')!);
  const owners = records(evidence.find((s) => s.name === 'Review ownership')!);
  const previous = kit.documents.find((d) => d.file === 'queue-review-snapshot.md')!.blocks!.find((b) => b.kind === 'table')!;
  const rows = source.map((r) => {
    const id = r['invoice-number'];
    const gross = Number(r['gross-total']);
    const retained = Number(previous.rows.find((row) => row[0] === id)![2].replace(/[£,]/g, ''));
    const assignment = owners.find((row) => row.Invoice === id)!;
    const owner = assignment['Accountable next-action owner'];
    const action = String(assignment['Review action']).replace(/; (.)/g, (_, letter: string) => `. ${letter.toUpperCase()}`);
    return { id, gross, retained, difference: Math.round((retained - gross) * 100) / 100, owner, action };
  });
  const total = (key: 'gross' | 'retained' | 'difference') => pounds(rows.reduce((pence, r) => pence + Math.round(r[key] * 100), 0) / 100);
  const how = [
    task('1–4', 'Identifies the held invoices', 'Is this the live queue?', 'Warning', ['S1', 'S2', 'S3'],
      'Six historical invoices are in scope, including an aged Apple approval.', 'Matched invoice IDs rather than supplier names to keep each hold distinct.', 'Fiona confirms the approval owner and due date.'),
    task('5–6', 'Checks the gross amounts', 'Does the retained review agree?', 'Fail', ['S1', 'S2'],
      `The retained total is ${total('retained')}, not ${total('gross')}.`, 'Compared each gross amount once. The review applied VAT twice to Dell.', 'The AP lead accepts or rejects the corrected copy.'),
    task('7–10', 'Assigns the next actions', 'Can any hold be cleared?', 'Warning', ['S1', 'S3', 'S4'],
      'The six holds still need evidence or a human decision.', 'Separated receipt checks, price disputes and approvals to avoid duplicate requests.', 'AP verifies current records and confirms each permitted action separately.'),
  ];
  return {
    short: 'invoices', date: '2026-11-03', category: 'finance', icon: 'Money', stem: 'Adventure Works - Indirect IT review - 3 November 2026', extra: [],
    scope: 'the six held IT invoices', decider: 'the AP team lead', sources: 'invoice extracts, the prior review, matching rules and correspondence',
    never: 'receipt goods, approve an invoice or pay it', offline: 'Use the historical six, not a live Coupa baseline. Do not advance the watermark. Leave current receipts, scope, contacts and clearance unverified.',
    how, headline: `Six invoices total ${total('gross')}. Correct the ${total('difference')} Dell overstatement in the review, not the invoice [S1] [S2].`,
    tiles: [tile('Six invoices', total('gross'), 'Source gross.'), tile('Retained review', total('retained'), 'Original kept.', 'warn'), tile('Overstatement', total('difference'), 'Dell only.', 'bad')],
    files: [file('excel', 'Checked review', 'Gross amounts and owners.'), file('word', 'Decision brief', 'Open holds and evidence needed.')],
    register: {
      sheet: 'Gross check', title: 'Historical invoice review',
      columns: [column('id', 'Invoice'), money('gross', 'Source gross'), money('retained', 'Retained review'), money('difference', 'Excess', '{retained}-{gross}'),
        column('owner', 'Owner'), column('action', 'Evidence needed')], rows, totals: ['gross', 'retained', 'difference'],
    },
    chart: { title: 'Invoice gross and retained review', categories: rows.map((r) => r.id), series: [{ name: 'Source', values: rows.map((r) => r.gross) }, { name: 'Review', values: rows.map((r) => r.retained) }] },
    doc: { title: 'Team lead review checkpoint', sections: [
      section('Correct the review only', `The source total is ${total('gross')}. INV-DL-30917 was already gross at £6,930. Multiplying by 1.20 produced £8,316 in the retained review. Keep the receipt hold open [S1] [S2].`),
      section('Owned actions', ...rows.map((r) => `${r.id} • ${r.owner}: ${r.action} [S1]`)),
      section('Before any contact', 'Preserve the existing TechDirect dispute. The £640 difference is gross, not a verified net credit. Check VAT and invoice type [S3] [S4].',
        'Read current receipts before asking for missing units. A supplier promise is not delivery. Confirm the target, audience and exact text before any action [S3] [S4].'),
    ] },
  };
}

function example(name: string, kit: DemoKit) {
  switch (name) {
    case 'draft-decision-brief': return range(kit, false);
    case 'review-decision-brief': return range(kit, true);
    case 'recover-routine-orders': return recovery(kit, false);
    case 'prepare-recovery-decision': return recovery(kit, true);
    case 'resolve-supplier-invoice-exceptions': return invoices(kit);
  }
}
type Run = NonNullable<ReturnType<typeof example>>;

/** Preserve the full procedures, flags, guardrails and references. Move intake and record layouts out of the nearly full main file. */
function instructions(name: string, original: string, run: Run): SkillFile[] {
  const intake = original.slice(original.indexOf('## Before you start'), original.indexOf('## Workflow'));
  const records = original.slice(original.indexOf('## Outputs'), original.indexOf('## Human review and guardrails'));
  const reference = 'references/inputs-and-records.md';
  const working = `working/${run.short}`;
  const kit = `python3 ${working}-skill/scripts/cwkit.py`;
  const model = `${working}-run/model.json`;
  const card = `${working}-run/result-card.json`;
  const setup = `## Workflow

### Step 0: Set up silently

Use the skill folder shown by the tool, or find it:
\`D=/mnt/user-config/skills/${name}; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/${name} 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name ${name} 2>/dev/null | head -1); echo "$D"\`

Copy the scripts and schemas folders together into a fresh \`${working}-skill/\`. Check every script and schema, including [scripts/cwkit.py](scripts/cwkit.py) and [scripts/sample_files.py](scripts/sample_files.py), and run \`python3 -c "import openpyxl, docx, pptx, xlsxwriter"\`. If missing, say “The skill is not fully installed” and stop. Never improvise calculations.

Create these tasks by their exact names. For each, mark in progress, say what you will do and why, follow the numbered procedure below, report the finding and mark complete:

${run.how.map((t) => `- “${t.step}”: ${t.procedure}`).join('\n')}

### Step 1: Welcome

Show [${WELCOME_CARD}](${WELCOME_CARD}) as a raw Adaptive Card with \`render_ui\`. If the request selects sources, change only the last TextBlock (id \`start\`) to name that choice and skip the question. Otherwise ask once with \`AskUserQuestion\`, header “Information”:

- “Use the sample files”: ${run.scope} at fictional Adventure Works. Your files stay untouched.
- “Use files I choose”: attach files or name a SharePoint or OneDrive folder.
- “Search my Microsoft 365”: I will look for ${run.sources} and show matches before using them.

Say: “Everything stays in your Microsoft 365 tenant. I work with your permissions and read only what you choose or confirm. Nothing is moved, shared or sent.”

### Step 2: Gather

Read [${reference}](${reference}) for required inputs, access limits and record layouts. Copy chosen files into \`${working}-inputs/\`. Search only if chosen and confirm matches before reading. Never expand scope. Connector steps apply only to an explicitly authorised connected run. Choosing sources is not action consent.

For samples, run \`python3 ${working}-skill/scripts/sample_files.py "$D/${SAMPLE_FILES}" ${working}-inputs\` using [${SAMPLE_FILES}](${SAMPLE_FILES}). Label the run fictional. Use only these files and their stated clock. Skip searches, connectors, uploads, outgoing messages and system actions throughout. ${run.offline}

### Procedure

Run the domain scripts from \`${working}-skill/\` on fresh working copies. Use source values or script results only. Exit 0 means inspect the result, not clearance. A non-zero exit stops dependent work. Report the difference or error. Never force agreement.`;
  const outputs = `## Outputs

${run.files.map((f) => `- ${f.name} (${f.kind === 'excel' ? 'Excel' : 'Word'}): ${f.text}`).join('\n')}

Keep the detailed working records in the restricted run folder per [${reference}](${reference}). Use their verified content for these outputs, not duplicate attachments.

1. Write \`${model}\` following [${PACK_MODEL}](${PACK_MODEL}). Replace example values with this run's facts. Set \`outputs.make\` to what you deliver. Cite [S1], [S2]. Use the exact task names in \`meta.steps\` and \`page.how\`: what each read, found, did and why, and left to people. Include \`page.check\` and the Run record.
2. Run \`${kit} check ${model}\`. Fix all model problems, never alter evidence.
3. Run \`${kit} build ${model} ${working}-out --card ${card}\`. Verify the built files against the working records. Stop if validation fails.
4. Use \`CopyArtifact\` once per file in \`${working}-out/\`, including “What Cowork did”. Create only. Add “ v2” before an occupied extension and confirm each copy.
5. Pass \`${card}\` unchanged to \`render_ui\`, or list the same facts if unavailable. In at most 150 words give the result, reasons, sources, limits and first check. Say what to open first and offer one next step. The page explains the run for a manager.

## Example on the sample files

Check values only, never defaults. ${run.headline}

`;
  const body = original.replace('metadata:\n', `metadata:\n  category: ${run.category}\n  icon: ${run.icon}\n`)
    .replace(`${intake}## Workflow`, setup).replace(records, outputs);
  const detail = `# Inputs and records\n\nThe source choice in SKILL.md governs all searches and actions. The sample uses only its files, never connected defaults. These are the full operational records, not extra attachments.\n\n${intake}${records}`;
  return [{ path: 'SKILL.md', body }, { path: reference, body: detail.replaceAll('](references/', '](') }];
}

function framedFiles(fixture: SampleWorkshop, skill: Skill, kit: DemoKit, run: Run): SkillFile[] {
  const request = fixture.suggestions.find((s) => s.id === skill.suggestionId)?.triggers[0] ?? skill.title;
  const outcome = fixture.case?.outcomes.find((o) => o.skill === skill.name);
  const company = 'Adventure Works';
  const documents = [...kit.documents, ...run.extra].map(({ basis: _basis, mail, ...doc }) => {
    if (!mail) return doc;
    const time = mail.date?.match(/(\d\d:\d\d) GMT/)?.[1];
    return { ...doc, mail: { from: mail.from.split(' <')[0], to: kit.persona, subject: mail.subject, date: time ? `${run.date}T${time}:00Z` : run.date } };
  });
  const samples = {
    schema: 'cowork-samples/1', company, documents, about: `Fictional files for ${run.scope}. ${kit.flaw?.what ?? ''}`,
    answers: [{ question: 'Which evidence?', answer: `Only these files at ${run.date}. Keep any gaps open.` },
      { question: 'Who decides?', answer: run.decider }],
  };
  const welcome = welcomeCard({
    title: request, intro: `I will check ${run.sources} and show you the evidence. You decide what to do next.`,
    steps: run.how.map(({ step, check }) => ({ name: step, text: check })),
    outputs: [...run.files, file('html', 'What Cowork did', 'Sources and checks, step by step.')],
    decider: run.decider, pack: run.files[0].name.toLowerCase(), never: run.never,
  });
  const how = run.how.map(({ step, read, found, did, left }) => ({
    step, read, found: `${found.slice(0, -1)} ${read.map((s) => `[${s}]`).join(' ')}.`, did, left,
  }));
  const open = run.how.filter((s) => s.result !== 'Pass');
  const model = {
    schema: 'cowork-pack/1',
    meta: {
      company, work: skill.title, skill: skill.name, pack_title: run.files[0].name, scenario_title: request, period: run.date, as_of: run.date,
      currency: 'GBP', unit: '', basis: 'Fictional files only', decider: run.decider, persona: kit.persona, preparer: kit.persona, industry: 'Retail',
      source_choice: 'the sample files', status: 'Draft for review', file_stem: run.stem,
      steps: how.map((t) => t.step), step_results: run.how.map((t) => t.found), step_details: how.map((t) => `${t.did} ${t.found}`),
      people_steps: how.map((t) => t.left),
      kpi: { label: outcome?.name ?? skill.title, movement: outcome && movement(outcome, { t: tFor('en-GB'), locale: 'en-GB', currency: 'GBP' }),
        movement_label: 'Pilot estimate, not an observed result', benefit: outcome?.link, fine: outcome?.baseline.source },
    },
    headline: run.headline, summary: how.map((t) => t.found), kpis: run.tiles, register: run.register, doc: run.doc,
    sources: documents.map(({ title, purpose, kind, file }, i) => ({ id: `S${i + 1}`, title, file, kind, stands_for: purpose, used: true })),
    checks: run.how.map(({ check, result, found, read }, i) => ({ id: `C${i + 1}`, name: check, result, detail: found, sources: read })),
    findings: open.map(({ check, result, found, did, left, read }) => ({ title: check, status: result === 'Fail' ? 'Gap' : 'Needs review', what: found, why: did, action: left, sources: read })),
    charts: [{ id: 'main', type: 'column', format: 'money', unit: 'GBP', ...run.chart }],
    sheets: [{ name: 'Run record', title: 'Run record', columns: [column('field', 'Field'), column('value', 'Value')], rows: [
      { field: 'Skill', value: skill.name }, { field: 'As at', value: run.date }, { field: 'Scope', value: `Fictional sample: ${run.scope}` },
      { field: 'Source files', value: documents.map((d) => d.file).join(', ') }, { field: 'Limits', value: 'No live reads, writes or messages.' },
      { field: 'Reviewer and decision', value: '' }, { field: 'Reviewer minutes', value: '' }, { field: 'Credits from usage reporting', value: '' },
    ] }],
    page: { how, check: open.map((t) => t.left), manager_note: run.headline, next_steps: [how.at(-1)!.left], chart: 'main' },
    outputs: { make: run.files.map((f) => f.kind === 'excel' ? 'workbook' : 'document') },
  };
  const json = (path: string, value: unknown) => ({ path, body: `${JSON.stringify(value, null, 1)}\n` });
  return [
    ...instructions(skill.name, skill.files.find((f) => f.path === 'SKILL.md')!.body, run),
    ...skill.files.filter((f) => f.path !== 'SKILL.md'),
    json(WELCOME_CARD, welcome), json(SAMPLE_FILES, samples), json(PACK_MODEL, model),
    ...kitFiles().map(([path, body]) => ({ path, body })),
  ];
}

/** Only when seeding Studio's own sample. Neither the shared fixtures nor existing or imported workshops are rewritten. */
export function frameSample(fixture: SampleWorkshop): SampleWorkshop {
  const kit = fixture.demoKit;
  if (!kit) return fixture;
  const skills = fixture.skills.map((skill) => {
    if (skill.target !== 'cowork' || skill.files.some(({ path }) => KIT_PATHS.has(path) || [WELCOME_CARD, SAMPLE_FILES, PACK_MODEL].includes(path))) return skill;
    const run = example(skill.name, kit);
    return run ? { ...skill, files: framedFiles(fixture, skill, kit, run) } : skill;
  });
  return { ...fixture, skills };
}
