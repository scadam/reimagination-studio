import { readFileSync } from 'node:fs';
import { repoPath } from '../env';
import type { Process, Tree } from '../model';
import type { LibraryCatalog } from '../scenario-library/types';
import { EXAMPLE_POSITION } from '../position';

/**
 * Ready-made arguments for the Studio connector's tools in the service owners' endpoint tester.
 * Each example's label is a message key with its values, so the tester shows it in the owner's language; the arguments
 * are what Cowork would send. The Studio's examples that read point at the owner's latest analysed workshop, so they show real data;
 * those that change something or run a model point only at the tester's own test process and workshop (which its create examples
 * make), never at an organisation's work: the owner picks one deliberately if they want to.
 */
export type Example = { key: string; params?: Record<string, string>; args: Record<string, unknown> };
/** A list to pick an argument's value from in the tester: the property, the tools it is for (every tool when left out) and the options. */
export type Picker = { prop: string; tools?: string[]; options: { value: string; label: string }[] };
type Schema = { type?: string; enum?: unknown[]; properties?: Record<string, Schema>; required?: string[]; items?: Schema; default?: unknown; minimum?: number };
/** What the examples fill in: a workshop to read, the tester's own test workshop and process, a library skill, today, a language. */
export type ExampleContext = {
  /** For reading: the owner's latest analysed workshop (else their latest), with its process and organisation. */
  workshop: string; workshopName: string; process: string; customer: string;
  /** For changing things and running models: the tester's own test workshop and process, or what to do to make them. */
  testWorkshop: string; testProcess: string;
  /** A skill of the Copilot Cowork scenario library, and the scenario_id the catalogue gives it. */
  skill: string; scenario: string; today: string; language: string;
};

/** What the tester's create examples make, and how it knows them again: a process with this summary, and a workshop of this name in it. */
export const TEST = { customer: 'Contoso', process: 'Supplier invoice exceptions', summary: 'Created by the endpoint tester.', workshop: 'Endpoint tester' } as const;
/** Stands in for the test workshop's ID until the owner makes it with create_workshop, so no example points at an organisation's work. */
export const NO_TEST_WORKSHOP = '<workshop_id: make your test workshop with create_workshop first>';
/** Stands in for the test process's ID until the owner makes it with create_customer_process. */
export const NO_TEST_PROCESS = '<process_id: make your test process with create_customer_process first>';

const ex = (key: string, args: Record<string, unknown>, params?: Record<string, string>): Example => ({ key, args, ...(params ? { params } : {}) });

let shipped: LibraryCatalog['skills'] | undefined;
/** The Copilot Cowork scenario library's skills as the Studio ships them (config/scenario-library), for the examples and the picker. */
const shippedSkills = () => (shipped ??= (JSON.parse(readFileSync(repoPath('config', 'scenario-library', 'catalog.json'), 'utf8')) as LibraryCatalog).skills);

const NOTE = Buffer.from('Endpoint tester note: the supplier invoice exceptions team clears about forty exceptions a day by hand.\n', 'utf8').toString('base64');
/** A skill as Cowork keeps it, for import_skills: its front matter names it. */
const SKILL = Buffer.from('---\nname: endpoint-tester-skill\ndescription: Lists the supplier invoice exceptions to clear today. Use when asked "what needs clearing today?".\n---\n\n# Endpoint tester skill\n\nList the open exceptions, oldest first.\n', 'utf8').toString('base64');
const ARTIFACT = '<artifact_id from list_artifacts>';
/** A transparent PNG of one pixel: an image the schema accepts. */
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

/** A value for a property the examples do not set: what Cowork would have to send at the least, from the schema. */
function sample(name: string, s: Schema, c: ExampleContext): unknown {
  if (s.enum?.length) return s.enum[0];
  if (s.default !== undefined) return s.default;
  // A tool added to the contract later may change things: it gets the test workshop, never an organisation's.
  const known: Record<string, unknown> = {
    workshop_id: c.testWorkshop, process_id: c.testProcess, scenario_id: c.scenario, skill: c.skill, customer_name: TEST.customer, date: c.today,
    title: TEST.workshop, process_name: TEST.process, industry: 'manufacturing', kit_version: 'workshop-kit@0.2.0',
    version: '1.0.0', plugin_version: '1.0.0', build_tag: 'RS-ABCDEF', msx_opportunity_number: '7-ABCDEFGHIJ',
    artifact_id: ARTIFACT, job_id: '<job_id from a tool that starts a job>', server_id: '<server_id from get_demo_hosting>',
    slot_id: '<slot_id from get_artifact>', image: PIXEL,
  };
  if (name in known) return known[name];
  switch (s.type) {
    case 'integer': case 'number': return s.minimum ?? 1;
    case 'boolean': return false;
    case 'array': return s.items ? [sample(name.replace(/s$/, ''), s.items, c)] : [];
    case 'object': return Object.fromEntries((s.required ?? []).map((k) => [k, sample(k, s.properties?.[k] ?? {}, c)]));
    default: return `<${name}>`;
  }
}

/** The least a call needs: every required argument, with a value that fits its schema. */
export function skeleton(schema: Schema, c: ExampleContext): Record<string, unknown> {
  return Object.fromEntries((schema.required ?? []).map((k) => [k, sample(k, schema.properties?.[k] ?? {}, c)]));
}

const newestFirst = (a: { createdAt: string; updatedAt?: string }, b: { createdAt: string; updatedAt?: string }) =>
  (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt);
const madeLast = (a: { createdAt: string }, b: { createdAt: string }) => b.createdAt.localeCompare(a.createdAt);

/** What the examples point at in the owner's workspace (see the note at the top), and the language their setup is in. */
export function contextOf(tree: Tree | undefined, language = 'en-GB'): ExampleContext {
  const workshops = tree?.workshops ?? [];
  const processes = tree?.processes ?? [];
  const read = [...workshops].sort((a, b) => Number(Boolean(b.analysed)) - Number(Boolean(a.analysed)) || newestFirst(a, b))[0];
  const process = processes.find((p) => p.id === read?.processId) ?? processes[0];
  const customer = tree?.customers.find((x) => x.id === process?.customerId);
  // The test process and workshop the tester made last: a workshop of the tester's name counts only in a test process.
  const testProcesses = processes.filter((p: Process) => p.summary === TEST.summary).sort(madeLast);
  const testWorkshop = workshops.filter((w) => w.name === TEST.workshop && testProcesses.some((p) => p.id === w.processId)).sort(madeLast)[0];
  const testProcess = testProcesses[0];
  const skills = shippedSkills();
  const skill = skills.find((s) => s.skill === 'prepare-monthly-pnl-variance') ?? skills[0];
  return {
    workshop: read?.id ?? '<workshop_id from find_customer_processes>', workshopName: read?.name ?? '',
    process: process?.id ?? '<process_id from find_customer_processes>', customer: customer?.name ?? '',
    testWorkshop: testWorkshop?.id ?? NO_TEST_WORKSHOP, testProcess: testProcess?.id ?? NO_TEST_PROCESS,
    skill: skill?.skill ?? '', scenario: skill?.scenario_id ?? '', today: new Date().toISOString().slice(0, 10), language,
  };
}

/** The Studio connector's examples: one or more for each tool; a tool added to the contract later gets its required arguments. */
export function studioExamples(tools: { name: string; inputSchema: Record<string, unknown> }[], c: ExampleContext): Record<string, Example[]> {
  const w = c.workshop, t = c.testWorkshop;
  const onRead = (args: Record<string, unknown>) => (c.workshopName ? ex('admin.ep.ex.onWorkshop', args, { name: c.workshopName }) : ex('admin.ep.ex.required', args));
  const onTest = (args: Record<string, unknown>) => ex('admin.ep.ex.onTest', args);
  const known: Record<string, Example[]> = {
    get_studio_status: [ex('admin.ep.ex.simple', {})],
    find_customer_processes: [ex('admin.ep.ex.all', {}), ...(c.customer ? [ex('admin.ep.ex.customer', { customer_name: c.customer }, { name: c.customer })] : [])],
    create_customer_process: [ex('admin.ep.ex.test', { customer_name: TEST.customer, process_name: TEST.process, industry: 'Manufacturing', summary: TEST.summary })],
    create_workshop: [ex('admin.ep.ex.testWorkshop', { process_id: c.testProcess, title: TEST.workshop, stage: 'self_serve' })],
    add_evidence: [ex('admin.ep.ex.note', { workshop_id: t, items: [{ file: NOTE, file_name: 'endpoint-tester-note.txt', kind: 'notes', classification: 'non_business', description: 'A one-line note from the endpoint tester.' }] })],
    analyse_workshop: [ex('admin.ep.ex.quick', { workshop_id: t, depth: 'quick' }), ex('admin.ep.ex.full', { workshop_id: t, depth: 'full' })],
    get_job: [ex('admin.ep.ex.simple', { job_id: '<job_id from a tool that starts a job>', wait_seconds: 25 })],
    get_workshop: [ex('admin.ep.ex.parts', { workshop_id: w, include: ['analysis', 'case'] }), onRead({ workshop_id: w })],
    forge_skills: [onTest({ workshop_id: t, target: 'cowork' })],
    build_mcp_servers: [onTest({ workshop_id: t, hosting: 'demo' })],
    create_presentation: [onTest({ workshop_id: t, style: 'executive' })],
    set_presentation_image: [ex('admin.ep.ex.required', { artifact_id: ARTIFACT, slot_id: '<slot_id from get_artifact>', image: PIXEL })],
    export_cowork_plugin: [onTest({ workshop_id: t })],
    list_artifacts: [onRead({ workshop_id: w })],
    get_artifact: [ex('admin.ep.ex.required', { artifact_id: ARTIFACT })],
    deliver_artifacts: [ex('admin.ep.ex.required', { artifact_ids: [ARTIFACT] })],
    find_scenarios: [ex('admin.ep.ex.search', { query: 'invoice', limit: 5 }), ex('admin.ep.ex.stats', { industry: 'manufacturing', include_stats: true, limit: 3 }),
      ex('admin.ep.ex.fit', { query: 'cancer MDT meeting preparation', industry: 'healthcare', limit: 5 })],
    personalise_scenario: [ex('admin.ep.ex.required', { scenario_id: '<scenario_id from find_scenarios>', accounts: [{ customer_name: TEST.customer }], outputs: ['customer_pre_read'] })],
    publish_scenario: [onTest({ workshop_id: t, title: 'Endpoint tester scenario', industry: 'manufacturing' })],
    list_jobs: [ex('admin.ep.ex.recent', { limit: 10 })],
    find_artifacts: [ex('admin.ep.ex.decks', { kind: 'presentation', limit: 10 })],
    get_demo_hosting: [ex('admin.ep.ex.all', {})],
    set_demo_hosting: [ex('admin.ep.ex.required', { server_id: '<server_id from get_demo_hosting>', action: 'extend', days: 7 })],
    record_outcome: [onTest({ workshop_id: t, event: 'demo_shown', date: c.today, note: 'Recorded by the endpoint tester.' })],
    review_case: [onTest({ workshop_id: t })],
    adjust_case: [onTest({ workshop_id: t, instruction: 'The team is six people today; the figure comes from the operations lead.' })],
    produce_demo: [ex('admin.ep.ex.videoDeck', { workshop_id: t, scope: 'video_deck' }), ex('admin.ep.ex.full', { workshop_id: t, scope: 'full' })],
    build_customer_demo: [ex('admin.ep.ex.customerDemo', { customer_name: TEST.customer })],
    get_usage_report: [ex('admin.ep.ex.days', { days: 30 }, { n: '30' }), ex('admin.ep.ex.people', { days: 7, include: ['people'], limit: 20 })],
    get_patterns: [ex('admin.ep.ex.simple', {})],
    inspect_workshops: [onRead({ workshop_ids: [w], include: ['case', 'diagnosis'] })],
    browse_cowork_scenarios: [ex('admin.ep.ex.simple', {}), ex('admin.ep.ex.industry', { industry: 'manufacturing' }), ex('admin.ep.ex.single', { skill: c.skill })],
    list_cowork_scenarios: [ex('admin.ep.ex.simple', {})],
    get_cowork_scenario: [ex('admin.ep.ex.single', { skill: c.skill }), ex('admin.ep.ex.full', { skill: c.skill, include: ['readme'] })],
    get_cowork_media: [ex('admin.ep.ex.still', { kind: 'library', name: `${c.skill}/poster.png` })],
    prepare_cowork_demo: [ex('admin.ep.ex.customerDemo', { skill: c.skill, customer_name: TEST.customer, persona_role: 'FP&A analyst' })],
    move_workshop: [onTest({ workshop_id: t, process_id: c.testProcess })],
    get_demo_design: [onRead({ workshop_id: w })],
    set_up_studio: [ex('admin.ep.ex.simple', {})],
    get_studio_setup: [ex('admin.ep.ex.simple', {})],
    show_studio_start: [ex('admin.ep.ex.simple', {})],
    // The owner's own language, so that trying the save changes nothing.
    save_studio_setup: [ex('admin.ep.ex.language', { language: c.language })],
    set_engagement: [onTest({ workshop_id: t, play: 2, path: 'process', path_answers: { budget_named: true, research_heavy: false }, sponsor_role: 'Head of Operations',
      attendees: ['Operations lead', 'Analyst', 'IT partner'], dates: { workshop_1: c.today } })],
    get_question_bank: [onRead({ workshop_id: w }), ex('admin.ep.ex.single', { workshop_id: w, sets: ['sponsor'] })],
    next_questions: [onRead({ workshop_id: w, notes: 'The operations lead said intake takes two days; the analyst re-keys each order by hand.', limit: 3 })],
    plan_pilot: [onTest({ workshop_id: t, weeks: 6, cohort_size: 20, user_type: 'Operations analysts', scope: 'Order intake, end to end' })],
    // A made-up account, kept on the tester's own workshop so that no organisation is created (in a Studio that keeps positions).
    ...(EXAMPLE_POSITION ? { set_account_position: [onTest({ workshop_id: t, position: EXAMPLE_POSITION })] } : {}),
    get_journey: [ex('admin.ep.ex.simple', {}), ex('admin.ep.ex.single', { customer_name: c.customer })],
    record_review: [onTest({ workshop_id: t, status: 'on_track', learnings: 'Recorded by the endpoint tester.' })],
    import_skills: [onTest({ workshop_id: t, file: SKILL, file_name: 'SKILL.md' })],
  };
  return Object.fromEntries(tools.map((t) => [t.name, known[t.name] ?? [ex('admin.ep.ex.required', skeleton(t.inputSchema as Schema, c))]]));
}

/** Lists to pick an ID from, for the properties that take one: every workshop and process of the owner's, newest first. */
export function studioPickers(tree: Tree | undefined): Picker[] {
  const processes = new Map((tree?.processes ?? []).map((p) => [p.id, p]));
  const customers = new Map((tree?.customers ?? []).map((c) => [c.id, c.name]));
  const where = (processId: string) => { const p = processes.get(processId); return p ? `${customers.get(p.customerId) ?? ''} · ${p.name}` : ''; };
  const workshops = [...(tree?.workshops ?? [])].sort(newestFirst).map((x) => ({ value: x.id, label: `${where(x.processId)} · ${x.name}` }));
  const procs = [...(tree?.processes ?? [])].sort(newestFirst).map((p) => ({ value: p.id, label: `${customers.get(p.customerId) ?? ''} · ${p.name}` }));
  const skills = shippedSkills().map((s) => ({ value: s.skill, label: `${s.title} · ${s.persona}` }));
  const all: Picker[] = [
    { prop: 'workshop_id', options: workshops },
    { prop: 'workshop_ids', options: workshops },
    { prop: 'process_id', options: procs },
    { prop: 'skill', tools: ['browse_cowork_scenarios', 'get_cowork_scenario', 'prepare_cowork_demo'], options: skills },
  ];
  return all.filter((p) => p.options.length);
}
