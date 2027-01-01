import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { normaliseCase } from '../case';
import { adventureWorks } from '../deck/workshop.fixture';
import { kitFor } from '../demo/kit';
import { tFor } from '../i18n/catalogs';
import type { DemoDocument, DemoKit } from '../model';
import { scenariosDir } from '../scenarios/catalog';
import { refusingLongText } from '../text-fit';
import { PRONUNCIATION } from '../voice/pronounce';
import { filmKey, filmReady, kitBasis, kitFresh, rehearsalBasis, voiceOutdated } from './basis';
import { applyFilmChanges, FilmChanges, restyled, undoEdit, withEdit } from './customise';
import { documentsZip, renderDocument } from './documents';
import { fitWords, LIMITS, tidyFilm, type FilmSpec } from './film-spec';
import { applyLanguage, LanguageArgs, wordsOf } from './language';
import { meetingStory } from './meeting';
import { THEME_LOOK } from './theme';
import { KitArgs, PROMPT_MAX, tidyKit } from './write';

const { workshop } = adventureWorks();
const films = JSON.parse(readFileSync(scenariosDir('films.json'), 'utf8')) as Record<string, { spec: Record<string, unknown> }>;
const design = () => KitArgs.parse(kitFor(workshop, []));

describe('the movie spec', () => {
  it('takes every movie of the library as it is', () => {
    expect(Object.keys(films).length).toBeGreaterThanOrEqual(50);
    const found = Object.entries(films).flatMap(([id, f]) => tidyFilm(f.spec).problems.map((x) => `${id}: ${x}`));
    expect(found).toEqual([]);
  });

  it('keeps the result as today\'s figure and the new one, or as the gain and its unit', () => {
    const fromTo = Object.values(films).find((f) => (f.spec.kpi as Record<string, unknown>).from !== undefined)!.spec;
    const gain = Object.values(films).find((f) => (f.spec.kpi as Record<string, unknown>).gain !== undefined)!.spec;
    expect(Object.keys(tidyFilm(fromTo).spec.kpi).sort()).toEqual(['from', 'label', 'to']);
    expect(Object.keys(tidyFilm(gain).spec.kpi).sort()).toEqual(['gain', 'label', 'unit']);
    const missing = tidyFilm({ ...fromTo, kpi: { label: 'On time', from: '80%' } });
    expect(missing.problems).toContain('kpi.to is missing.');
  });

  it('cuts text a little over its box at a word, and sends back text far over it or wrong counts', () => {
    const base = Object.values(films)[0].spec;
    const near = 'x'.repeat(LIMITS.persona - 6) + ' overrun';
    const r = tidyFilm({ ...base, persona: near, title: 'A title much too long for the box it has to fit inside here', today: ['One'] });
    expect(r.spec.persona.length).toBeLessThanOrEqual(LIMITS.persona);
    expect(r.problems).toEqual(expect.arrayContaining([expect.stringMatching(/^title: \d+ characters, over the \d+ allowed/), 'today must have 4 items; it has 1.']));
    expect(r.problems.some((p) => p.startsWith('persona'))).toBe(false);
    expect(tidyFilm({ ...base, accent: 'gold' }).problems).toContain('accent must be one of violet, blue, pink, teal, amber, green, cyan, purple.');
  });

  it('cuts at a word, never mid-word, and without an ellipsis', () => {
    expect(fitWords('Prepare the monthly supplier review pack', 24)).toBe('Prepare the monthly');
    expect(fitWords('Short', 24)).toBe('Short');
    expect(fitWords('Supercalifragilisticexpialidocious', 10)).toBe('Supercalif');
  });
});

describe('the demo design', () => {
  it('accepts a single complete job with one real input, one result and no contrived exception', () => {
    const input = design();
    input.documents = input.documents.slice(0, 1);
    input.steps = [{ ...input.steps[0], prompt: `Prepare the review from ${input.documents[0].file}.`, documents: [input.documents[0].file] }];
    delete input.flaw;
    const original = tidyFilm(input.film).spec;
    input.film = { ...input.film, sources: original.sources.slice(0, 1), outputs: original.outputs.slice(0, 1) };
    const { kit, problems } = tidyKit(input, workshop);
    expect(problems).toEqual([]);
    expect(kit).not.toHaveProperty('flaw');
    const saved: DemoKit = { ...kit!, version: 1, locale: 'en-GB', basis: kitBasis(workshop, 'en-GB'), createdAt: '2026-12-17' };
    const story = meetingStory(workshop, saved, tFor('en-GB'), 'en-GB');
    expect(story).toMatchObject({ inputs: input.steps[0].documents, result: input.meeting.result, baseline: '61%', target: '85%' });
    expect(story.estimated_credits).toMatch(/planning estimate.*Copilot Credits/i);
    const c = normaliseCase(workshop.case!);
    c.cost.runsPerItem.value = null;
    expect(meetingStory({ ...workshop, case: c }, saved, tFor('en-GB'), 'en-GB')).not.toHaveProperty('estimated_credits');
  });

  it('accepts the demo-mode design, every part agreeing with the others', () => {
    const { kit, problems } = tidyKit(design(), workshop);
    expect(problems).toEqual([]);
    const files = kit!.documents.map((d) => d.file);
    for (const s of kit!.steps) for (const f of s.documents) expect(files).toContain(f);
    expect(files).toContain(kit!.flaw!.document);
    expect(kit!.narration.map((n) => n.beat)).toEqual([...kit!.narration.map((n) => n.beat)].sort((a, b) => ['today', 'pain', 'ask', 'reading', 'working', 'reply', 'output', 'review', 'decide', 'result'].indexOf(a) - ['today', 'pain', 'ask', 'reading', 'working', 'reply', 'output', 'review', 'decide', 'result'].indexOf(b)));
    // The case has a baseline and a target, so the film shows today's figure and the new one.
    expect(Object.keys((kit!.film as { kpi: object }).kpi).sort()).toEqual(['from', 'label', 'to']);
  });

  it('sends back a design whose parts disagree, saying what to fix', () => {
    const v = design();
    v.steps[0].documents.push('Missing file.xlsx');
    v.flaw = { ...v.flaw!, document: 'Nowhere.docx', step: 9 };
    v.documents.push({ ...v.documents[1], file: 'Unused note.docx', title: 'Unused note' });
    v.narration = v.narration.slice(0, 3);
    const { kit, problems } = tidyKit(v, workshop);
    expect(kit).toBeUndefined();
    expect(problems).toEqual(expect.arrayContaining([
      expect.stringMatching(/^steps\[0\] uses Missing file\.xlsx, which is not one of the documents/),
      'flaw.document Nowhere.docx is not one of the documents.',
      expect.stringMatching(/^flaw\.step must be a step number from 1 to 3/),
      'No step uses Unused note.docx: name it in a prompt, or leave the document out.',
      expect.stringMatching(/^Write eight to ten narration lines/),
    ]));
  });

  it('names files so that the zip, Windows and Cowork accept them, and the prompts name them as saved', () => {
    const v = design();
    const before = v.documents[0].file, odd = 'Q3: returns / refunds?.xlsx';
    v.documents[0] = { ...v.documents[0], file: odd };
    for (const s of v.steps) { s.documents = s.documents.map((d) => (d === before ? odd : d)); s.prompt = s.prompt.split(before).join(odd); }
    if (v.flaw?.document === before) v.flaw.document = odd;
    const { kit, problems } = tidyKit(v, workshop);
    expect(problems).toEqual([]);
    expect(kit!.documents[0].file).toBe('Q3 returns refunds.xlsx');
    expect(kit!.steps[0].documents).toContain('Q3 returns refunds.xlsx');
    expect(kit!.steps[0].prompt).toContain('Q3 returns refunds.xlsx');
    expect(kit!.steps.map((s) => s.prompt).join(' ')).not.toContain(odd);
  });

  it('sends back a prompt that writes out what the skill already holds, to be typed as a person would', () => {
    const raw = kitFor(workshop, []);
    raw.steps[0].prompt += ' Check every record against each rule, cite the source of every figure, keep the old evidence, and stop for my review.'.repeat(4);
    const refused = refusingLongText(true, () => KitArgs.safeParse(raw));
    expect(refused.success).toBe(false);
    expect(refused.error!.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['steps.0.prompt', expect.stringMatching(new RegExp(`over the ${PROMPT_MAX} allowed`))]]);
    // After the tool has asked twice, the prompt keeps its whole sentences within the limit.
    expect(KitArgs.parse(raw).steps[0].prompt.length).toBeLessThanOrEqual(PROMPT_MAX);
    expect(design().steps.every((s) => s.prompt.length <= PROMPT_MAX)).toBe(true);
  });
});

describe('the movie follows the designed process', () => {
  it('maps the movie onto the two process maps, and the movie draws the stages', () => {
    const { kit, problems } = tidyKit(design(), workshop);
    expect(problems).toEqual([]);
    const flow = kit!.flow!;
    const toBe = workshop.toBe!.nodes.map((n) => n.id);
    expect(flow.stages.length).toBeGreaterThanOrEqual(3);
    expect(flow.stages.flatMap((s) => s.nodes)).toEqual(toBe);
    expect(flow.steps).toHaveLength((kit!.film as { steps: string[] }).steps.length);
    expect(flow.today.every((id) => workshop.asIs!.nodes.some((n) => n.id === id))).toBe(true);
    expect((kit!.film as { flow: unknown }).flow).toEqual({ stages: flow.stages.map(({ label, who }) => ({ label, who })), at: flow.steps, decide: flow.decide });
  });

  it('sends back a movie that does not follow the process', () => {
    const missing = design();
    delete missing.flow;
    expect(tidyKit(missing, workshop).problems).toEqual([expect.stringMatching(/^flow: give the to-be process as 4 to 7 stages/)]);

    const v = design();
    v.flow = [...v.flow!].reverse();
    v.flow[0] = { ...v.flow[0], nodes: [...v.flow[0].nodes, 'n404'], label: 'A stage label far too long for the strip' };
    v.step_stages = [3, 2, 1, 1, 1, 1];
    v.today_nodes = ['nowhere'];
    const { kit, problems } = tidyKit(v, workshop);
    expect(kit).toBeUndefined();
    expect(problems).toEqual(expect.arrayContaining([
      expect.stringMatching(/^flow\[0\]\.label: \d+ characters, over the 30 allowed/),
      expect.stringMatching(/^flow\[0\]\.nodes: n404 is not an id of the to-be steps/),
      expect.stringMatching(/^flow: stage 2 \(".*"\) starts before stage 1/),
      'step_stages: the movie\'s steps follow the process, so their stages never go back.',
      expect.stringMatching(/^today_nodes: give, for each of film\.today in order/),
    ]));
    // A workshop without a designed process has nothing to map onto.
    expect(tidyKit(missing, { ...workshop, toBe: undefined }).problems).toEqual([]);
  });

  it('keeps the flow in the movie\'s spec only when it is whole', () => {
    const spec = Object.values(films)[0].spec;
    const steps = (tidyFilm(spec).spec.steps).length;
    const flow = { stages: [{ label: 'Gather', who: 'agent' }, { label: 'Decide', who: 'person' }], at: Array(steps).fill(0), decide: 1 };
    expect(tidyFilm({ ...spec, flow }).spec.flow).toEqual(flow);
    expect(tidyFilm({ ...spec, flow: { ...flow, at: [0] } }).spec.flow).toBeUndefined();
    expect(tidyFilm({ ...spec, flow: { ...flow, at: Array(steps).fill(0).map((_, i) => (i ? 0 : 1)) } }).spec.flow).toBeUndefined();
    expect(tidyFilm({ ...spec, flow: { ...flow, stages: [{ label: 'Only one', who: 'agent' }] } }).spec.flow).toBeUndefined();
    expect(tidyFilm(spec).spec.flow).toBeUndefined();
  });

  it('gives a document that stands for a real report its real columns, in their order, with where they are documented', () => {
    const grounded = {
      ...workshop,
      grounding: {
        primerId: 'pr_0123456789abcdef', locale: 'en-GB' as const, at: '', reused: false, approved: false,
        primer: {
          process: 'Accounts payable', aliases: [], industry: 'Retail', region: 'General', summary: '', stages: [], roles: [], terms: [], rules: [], practices: [], measures: [],
          data: [{ name: 'Supplier invoice register', kind: 'report' as const, fields: ['Reference', 'Item', 'Value', 'Status', 'Check', 'Approver'], source: 1 }],
          sources: [{ title: 'AP guide', authority: 'professional' as const, url: 'https://example.org/ap' }],
        },
      },
    };
    const v = design();
    v.documents[0].basis = { data: 'supplier invoice register' };
    const ok = tidyKit(v, grounded);
    expect(ok.problems).toEqual([]);
    expect(ok.kit!.documents[0].basis).toEqual({ data: 'Supplier invoice register', source: 'AP guide', url: 'https://example.org/ap' });

    const wrong = design();
    wrong.documents[0].basis = { data: 'Supplier invoice register' };
    wrong.documents[0].sheets![0].columns = ['Reference', 'Amount', 'Value'];
    expect(tidyKit(wrong, grounded).problems).toEqual([expect.stringMatching(/stands for "Supplier invoice register": its columns must be real fields of it, with their exact names: Reference \| Item .* Not among them: Amount\.$/)]);
    wrong.documents[0].sheets![0].columns = ['Value', 'Reference', 'Item', 'Status', 'Check'];
    expect(tidyKit(wrong, grounded).problems).toEqual([expect.stringMatching(/keep its columns in their real order/)]);
    wrong.documents[0].basis = { data: 'Purchase order export' };
    expect(tidyKit(wrong, grounded).problems).toEqual([expect.stringMatching(/basis\.data "Purchase order export" is not one of the grounding's documents and data/)]);
  });
});

describe('the demonstration documents', () => {
  const doc = (d: Partial<DemoDocument> & Pick<DemoDocument, 'file' | 'kind'>): DemoDocument => ({ title: 'Supplier review', purpose: 'For the demo', ...d });
  const notice = tFor('en-GB')('kit.notice', { customer: 'Fabrikam' });

  it('writes Word, Excel, CSV, Markdown and email files that open, each saying it is synthetic', async () => {
    const blocks = [{ kind: 'heading', text: 'Supplier review' }, { kind: 'paragraph', text: 'All **eight** records checked.' }, { kind: 'table', columns: ['Item', 'Value'], rows: [['A', '1']] }] as DemoDocument['blocks'];
    const word = await renderDocument(doc({ file: 'Review.docx', kind: 'docx', blocks }), 'en-GB', 'Fabrikam');
    const wzip = await JSZip.loadAsync(word.bytes);
    expect(await wzip.file('word/document.xml')!.async('string')).toContain('Supplier review');
    expect((await Promise.all(Object.keys(wzip.files).filter((n) => /^word\/footer\d*\.xml$/.test(n)).map((n) => wzip.file(n)!.async('string')))).join('')).toContain('Synthetic data');

    const sheets = [{ name: 'Register', columns: ['Ref', 'Value'], rows: [['A-1', 1200], ['A-2', null]] }];
    const book = await renderDocument(doc({ file: 'Register.xlsx', kind: 'xlsx', sheets }), 'en-GB', 'Fabrikam');
    const xzip = await JSZip.loadAsync(book.bytes);
    expect(await xzip.file('xl/workbook.xml')!.async('string')).toContain(tFor('en-GB')('kit.aboutSheet'));

    const csv = await renderDocument(doc({ file: 'Register.csv', kind: 'csv', sheets: [{ name: 'Register', columns: ['Ref', 'Note'], rows: [['A-1', 'Late, again']] }] }), 'en-GB', 'Fabrikam');
    expect(csv.bytes.toString('utf8')).toBe('\uFEFFRef,Note\r\nA-1,"Late, again"\r\n');

    const md = await renderDocument(doc({ file: 'Notes.md', kind: 'md', blocks }), 'en-GB', 'Fabrikam');
    expect(md.bytes.toString('utf8')).toContain('| Item | Value |');
    expect(md.bytes.toString('utf8')).toContain(`*${notice}*`);

    const mail = await renderDocument(doc({ file: 'Note.eml', kind: 'eml', blocks, mail: { from: 'Directeur financier <cfo@example.com>', to: 'Équipe <team@example.com>', subject: 'Revue des fournisseurs — août' } }), 'fr-FR', 'Fabrikam');
    const eml = mail.bytes.toString('utf8');
    expect(eml).toMatch(/^From: Directeur financier <cfo@example\.com>\r\nTo: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?= <team@example\.com>\r\nSubject: =\?UTF-8\?B\?/);
    const body = Buffer.from(eml.split('\r\n\r\n')[1].replace(/\r\n/g, ''), 'base64').toString('utf8');
    expect(body).toContain('All eight records checked.');
    expect(body).toContain(tFor('fr-FR')('kit.notice', { customer: 'Fabrikam' }));
  });

  it('zips exactly the design\'s documents, named as the prompts name them', async () => {
    const { kit } = tidyKit(design(), workshop);
    const zip = await JSZip.loadAsync(await documentsZip({ documents: kit!.documents, locale: 'en-GB' }, 'Fabrikam'));
    expect(Object.keys(zip.files).filter((n) => !zip.files[n].dir).sort()).toEqual(kit!.documents.map((d) => d.file).sort());
  });
});

describe('when a design is out of date', () => {
  const saved = (w = workshop): DemoKit => ({
    version: 2, title: 't', premise: 'p', persona: 'r', steps: [], documents: [], film: {}, narration: [], locale: 'en-GB', basis: kitBasis(w, 'en-GB'), createdAt: '2026-01-01T00:00:00Z',
  });

  it('follows the analysis, the skills, the servers and the language', () => {
    const w = { ...workshop, demoKit: saved() };
    expect(kitFresh(w, 'en-GB')).toBe(true);
    expect(kitFresh(w, 'de-DE')).toBe(false);
    expect(kitFresh({ ...w, analysedAt: '2027-01-01T00:00:00Z' }, 'en-GB')).toBe(false);
    expect(kitFresh({ ...w, skills: [...w.skills, { ...w.skills[0], id: 'k_new', name: 'new-skill' }] }, 'en-GB')).toBe(false);
    expect(kitFresh({ ...w, servers: [] }, 'en-GB')).toBe(w.servers.length === 0);
    expect(kitFresh({ ...w, notes: 'A note does not change the design' } as typeof w, 'en-GB')).toBe(true);
  });

  it('requires a fresh design for changed skill rules but not a logo-only version', () => {
    const skill = { ...workshop.skills[0], id: 'k1', name: 'check', version: 1 };
    const w = { ...workshop, skills: [skill] };
    const demoKit = saved(w);
    expect(kitFresh({ ...w, demoKit, skills: [{ ...skill, version: 2 }] }, 'en-GB')).toBe(false);
    expect(kitFresh({ ...w, demoKit, skills: [{ ...skill, version: 2, contentVersion: 1 }] }, 'en-GB')).toBe(true);
  });

  it('ties a rehearsal to a checked plugin, including asset changes and the life of its demo servers', () => {
    const skills = workshop.skills.map((s) => ({ ...s, check: { errors: 0, warnings: 0, chars: 100, files: 4 } }));
    const w = { ...workshop, skills, demoKit: saved() };
    const proof = rehearsalBasis(w);
    expect(proof).toBeTruthy();
    expect(rehearsalBasis({ ...w, skills: workshop.skills })).toBeUndefined();
    expect(rehearsalBasis({ ...w, skills: skills.slice(1) })).toBeUndefined();
    expect(rehearsalBasis({ ...w, skills: skills.map((s) => ({ ...s, check: { ...s.check, errors: 1 } })) })).toBeUndefined();
    expect(rehearsalBasis({ ...w, servers: w.servers.map((s) => ({ ...s, expiresAt: '2020-01-01T00:00:00Z' })) })).toBeUndefined();
    const updated = rehearsalBasis({ ...w, skills: skills.map((s) => ({ ...s, version: 2, contentVersion: 1 })) });
    expect(updated).toBeTruthy();
    expect(updated).not.toBe(proof);
    const office = { ...w, suggestions: [], skills: skills.map((s) => ({ ...s, target: 'app' as const })) };
    expect(rehearsalBasis({ ...office, demoKit: saved(office) })).toBeUndefined();
  });

  it('keeps the movie\'s media with the design they were made from', () => {
    const kit = saved();
    const media = { key: filmKey(kit), seconds: 70, beats: {}, sound: true, poster: true, brand: '', at: '2026-01-01T00:00:00Z' };
    expect(filmKey(kit)).toBe('v2-en-GB');
    expect(filmReady({ ...workshop, demoKit: { ...kit, media } })).toBe(true);
    expect(filmReady({ ...workshop, demoKit: { ...kit, media } }, true)).toBe(false);
    expect(filmReady({ ...workshop, demoKit: { ...kit, media: { ...media, video: { bytes: 10, at: media.at } } } }, true)).toBe(true);
    expect(filmReady({ ...workshop, demoKit: { ...kit, version: 3, media } })).toBe(false);
    // An MP4 drawn before films carried the organisation's brand goes in no deck until the Studio has checked it against the brand once.
    expect(filmReady({ ...workshop, demoKit: { ...kit, media: { ...media, brand: undefined, video: { bytes: 10, at: media.at } } } }, true)).toBe(false);
    expect(filmReady({ ...workshop, demoKit: { ...kit, media: { ...media, brand: undefined } } })).toBe(true);
  });

  it('voices a movie again when a name in its narration is now said otherwise in its language, and only then', () => {
    const media = { key: 'v2-en-GB', seconds: 70, beats: {}, sound: true, poster: true, voice: { name: 'en-GB-SoniaNeural', lines: 9 }, at: 'x' };
    const narration = [{ beat: 'ask' as const, text: 'They ask Cowork for the brief.' }];
    expect(voiceOutdated({ media, narration, locale: 'en-GB' })).toBe(true);
    expect(voiceOutdated({ media: { ...media, voice: { ...media.voice, pronounced: PRONUNCIATION } }, narration, locale: 'en-GB' })).toBe(false);
    // The American voices already said it right; a narration without the name, or a film without a voice, says nothing wrongly.
    expect(voiceOutdated({ media, narration, locale: 'en-US' })).toBe(false);
    expect(voiceOutdated({ media, narration: [{ beat: 'ask', text: 'They ask for the brief.' }], locale: 'en-GB' })).toBe(false);
    expect(voiceOutdated({ media: { ...media, voice: undefined }, narration, locale: 'en-GB' })).toBe(false);
  });
});

describe('changing the movie in the person\'s words', () => {
  const designed = (): DemoKit => ({ ...tidyKit(design(), workshop).kit!, version: 3, locale: 'en-GB', basis: 'b', createdAt: '2026-01-01T00:00:00Z' });
  const change = (kit: DemoKit, v: Record<string, unknown>) => applyFilmChanges(kit, FilmChanges.parse({ note: 'Changed.', ...v }), { strict: true });

  it('shows the result as a gain instead of today\'s figure and the new one, with its narration, and changes nothing else', () => {
    const kit = designed();
    const film = kit.film as unknown as FilmSpec;
    expect(Object.keys(film.kpi).sort()).toEqual(['from', 'label', 'to']);
    const { change: made, problems } = change(kit, {
      film: { kpi: { label: film.kpi.label, gain: '20%', unit: 'faster' } },
      narration: [{ beat: 'result', text: 'Every month, twenty percent faster.' }],
    });
    expect(problems).toEqual([]);
    expect(made!.changed).toBe(true);
    expect(made!.film.kpi).toEqual({ label: film.kpi.label, gain: '20%', unit: 'faster' });
    const { kpi: _now, ...rest } = made!.film;
    const { kpi: _before, ...was } = film;
    expect(rest).toEqual(was);
    expect(made!.narration.find((n) => n.beat === 'result')!.text).toBe('Every month, twenty percent faster.');
    expect(made!.narration.filter((n) => n.beat !== 'result')).toEqual(kit.narration.filter((n) => n.beat !== 'result'));
  });

  it('sends back what the movie cannot show, saying what to fix', () => {
    const kit = designed();
    const steps = (kit.film as unknown as FilmSpec).steps.length;
    const { change: made, problems } = change(kit, {
      film: { kpi: { label: 'Faster', gain: '20 percent faster' }, steps: ['Read', 'Write'], subtitle: 'A new line', flow: {} },
      narration: [{ beat: 'ending', text: 'No such scene.' }],
      stages: ['Only one'],
    });
    expect(made).toBeUndefined();
    expect(problems).toEqual(expect.arrayContaining([
      expect.stringMatching(/^film\.kpi\.gain: 17 characters, over the 8 allowed/),
      'film.kpi.unit is missing.',
      expect.stringMatching(/^film\.subtitle is not part of the movie; its fields are /),
      expect.stringMatching(/^film\.flow is the designed process/),
      'film.steps must have 5 to 6 items; it has 2.',
      expect.stringMatching(new RegExp(`^film\\.steps: keep ${steps} steps`)),
      expect.stringMatching(/^narration\[0\]\.beat "ending" must be one of/),
      expect.stringMatching(/^stages: give every stage's label, in order/),
    ]));
  });

  it('renames the strip\'s stages and keeps the designed process', () => {
    const kit = designed();
    const labels = kit.flow!.stages.map((_, i) => `Stage ${i + 1}`);
    const { change: made, problems } = change(kit, { stages: labels });
    expect(problems).toEqual([]);
    expect(made!.flow!.stages.map((s) => s.label)).toEqual(labels);
    expect(made!.flow!.stages.map((s) => s.nodes)).toEqual(kit.flow!.stages.map((s) => s.nodes));
    expect(made!.film.flow).toEqual({ stages: made!.flow!.stages.map(({ label, who }) => ({ label, who })), at: kit.flow!.steps, decide: kit.flow!.decide });
  });

  it('says when nothing in the movie changes', () => {
    const kit = designed();
    const { change: made, problems } = change(kit, { film: { title: (kit.film as unknown as FilmSpec).title } });
    expect(problems).toEqual([]);
    expect(made!.changed).toBe(false);
  });

  it('makes media for each change under a key of its own, and Undo brings back the movie before with its media', () => {
    const base = designed();
    const media = { key: filmKey(base), seconds: 70, beats: {}, sound: true, poster: true, brand: '', video: { bytes: 10, at: 'x' }, at: 'x' };
    const kit = { ...base, media };
    const shorter = change(kit, { film: { result_line: 'Ready a day sooner' } }).change!;
    const one = withEdit(kit, shorter, { id: 'a1', instruction: 'Say it is ready a day sooner', note: 'Changed.', at: 'x' });
    expect([filmKey(kit), filmKey(one)]).toEqual(['v3-en-GB', 'v3.a1-en-GB']);
    expect(filmReady({ ...workshop, demoKit: one })).toBe(false);
    expect((one.film as unknown as FilmSpec).result_line).toBe('Ready a day sooner');
    const two = withEdit(one, change(one, { film: { pills: ['Sourced', 'Found first', 'You decide'] } }).change!, { id: 'b2', instruction: 'Shorter pills', note: 'Changed.', at: 'y' });
    expect(two.edits!.map((e) => e.id)).toEqual(['a1', 'b2']);

    const back = undoEdit(two)!;
    expect(filmKey(back)).toBe('v3.a1-en-GB');
    expect(back.film).toEqual(one.film);
    const first = undoEdit(back)!;
    expect(filmKey(first)).toBe('v3-en-GB');
    expect([first.film, first.narration, first.flow]).toEqual([kit.film, kit.narration, kit.flow]);
    expect(filmReady({ ...workshop, demoKit: first }, true)).toBe(true);
    expect([first.edits, first.undo]).toEqual([undefined, undefined]);
    expect(undoEdit(first)).toBeUndefined();
  });
});

describe('the movie\'s style', () => {
  const designed = (): DemoKit => ({ ...tidyKit(design(), workshop).kit!, version: 3, locale: 'en-GB', basis: 'b', createdAt: '2026-01-01T00:00:00Z' });

  it('changes the music, colours and backdrop at once, as a change with media of its own that Undo brings back', () => {
    const base = designed();
    const media = { key: filmKey(base), seconds: 70, beats: {}, sound: true, poster: true, brand: '', video: { bytes: 10, at: 'x' }, at: 'x' };
    const kit = { ...base, media };
    const { music, accent, bg } = THEME_LOOK.presales;
    const lively = restyled(kit, 'presales', { id: 'p1', at: 'y' })!;
    expect(lively.theme).toBe('presales');
    expect(lively.film).toEqual({ ...kit.film, music, accent, bg });
    expect(lively.narration).toEqual(kit.narration);
    expect([filmKey(lively), lively.media]).toEqual(['v3.p1-en-GB', undefined]);
    expect(lively.edits).toEqual([{ id: 'p1', at: 'y', instruction: '', note: '', theme: 'presales' }]);
    // The style it has already, or a film that already looks as the style does, changes nothing.
    expect(restyled(lively, 'presales', { id: 'p2', at: 'z' })).toBeUndefined();
    expect(restyled(kit, 'executive', { id: 'e1', at: 'z' })).toBeUndefined();

    // A change in words keeps the style, and so does undoing it; undoing the change of style brings back the film and media before it.
    const worded = withEdit(lively, applyFilmChanges(lively, FilmChanges.parse({ note: 'Changed.', film: { result_line: 'Ready a day sooner' } })).change!, { id: 'w1', instruction: 'Sooner', note: 'Changed.', at: 'z' });
    expect(worded.theme).toBe('presales');
    expect(undoEdit(worded)!.theme).toBe('presales');
    const back = undoEdit(lively)!;
    expect([back.theme, back.film, back.media]).toEqual([undefined, kit.film, media]);
    expect(filmReady({ ...workshop, demoKit: back }, true)).toBe(true);
  });
});

describe('the movie in another language', () => {
  const designed = (): DemoKit => ({ ...tidyKit(design(), workshop).kit!, version: 3, locale: 'en-GB', basis: 'b', createdAt: '2026-01-01T00:00:00Z' });
  /** Every word as a model would write it again in another language: here in capitals, which keeps each text's length. */
  const upper = (v: unknown): unknown => (typeof v === 'string' ? v.toUpperCase() : Array.isArray(v) ? v.map(upper)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, upper(x)])) : v);
  const written = (kit: DemoKit) => ({
    title: kit.title.toUpperCase(), film: upper(wordsOf(kit.film)) as Record<string, unknown>,
    narration: kit.narration.map((n) => ({ beat: n.beat, text: n.text.toUpperCase() })), stages: kit.flow!.stages.map((s) => s.label.toUpperCase()),
  });

  it('writes every word again and keeps what is not words: the style, the types, the flow and the goal', () => {
    const kit = designed();
    const { variant, problems } = applyLanguage(kit, LanguageArgs.parse(written(kit)), { strict: true });
    expect(problems).toEqual([]);
    const film = variant!.film as unknown as FilmSpec, main = kit.film as unknown as FilmSpec;
    expect([film.persona, film.reply, variant!.title]).toEqual([main.persona.toUpperCase(), main.reply.map((r) => r.toUpperCase()), kit.title.toUpperCase()]);
    expect([film.id, film.accent, film.music, film.motif, film.bg, film.goal]).toEqual([main.id, main.accent, main.music, main.motif, main.bg, main.goal]);
    expect(film.sources.map((s) => s[1])).toEqual(main.sources.map((s) => s[1]));
    expect(film.outputs.map((o) => [o.type, o.hl])).toEqual(main.outputs.map((o) => [o.type, o.hl]));
    expect(film.flow).toEqual({ ...main.flow, stages: main.flow!.stages.map((s) => ({ ...s, label: s.label.toUpperCase() })) });
    expect(variant!.narration).toEqual(kit.narration.map((n) => ({ beat: n.beat, text: n.text.toUpperCase() })));
  });

  it('sends back a version with words missing or too long for their box, saying what to fix', () => {
    const kit = designed();
    const v = written(kit);
    delete v.film.pills;
    v.film.persona = 'A persona written far too long for the box the movie has for it';
    const { variant, problems } = applyLanguage(kit, LanguageArgs.parse({ ...v, narration: v.narration.slice(1), stages: undefined }), { strict: true });
    expect(variant).toBeUndefined();
    expect(problems).toEqual(expect.arrayContaining([
      'film: give every field with its words in the language, each whole; missing: pills.',
      expect.stringMatching(/^film\.persona: \d+ characters, over the 43 allowed/),
      expect.stringMatching(/^narration: give every line, one for each of .*; missing: today\.$/),
      expect.stringMatching(/^stages: give every label of the strip of stages/),
    ]));
  });
});
