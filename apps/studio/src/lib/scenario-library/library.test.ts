/**
 * Tests for the Copilot Cowork scenario library as the scenarios app and its tools read it: the gallery's groups, the signed links and
 * the route that serves them, the skills' files as artifacts, and the views the tools return. GitHub is faked (testing.ts).
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';
import { forgetLibrary, libraryCatalog, parseCatalog } from './catalog';
import { downloadName, libraryArtifact, libraryArtifactId, libraryArtifacts } from './files';
import { functionByWords, functionOf, gallery, galleryFromPage, groupsOf, inGalleryOrder, industryOf } from './gallery';
import { libraryLink, verifyLibraryLink } from './links';
import { bundledCatalogText, libraryResponse } from './testing';
import { APP_RESULT_BYTES, discoveryView, findSkill, libraryList, searchSkills, skillDemoPlan, skillFileName, skillView, workOf } from './views';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-library-app-'));
delete process.env.STUDIO_STORAGE_ACCOUNT;
const ORIGIN = 'https://studio.test';

const calls: string[] = [];
function fakeGithub(override?: (url: string) => Response | undefined) {
  calls.length = 0;
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL) => {
    const url = String(input);
    calls.push(url);
    return override?.(url) ?? libraryResponse(url) ?? new Response('not here', { status: 404 });
  }));
}
beforeEach(() => { forgetLibrary(); fakeGithub(); });
afterAll(() => vi.unstubAllGlobals());

const route = () => import('@/app/api/scenarios/library/[skill]/[file]/route');
async function get(url: string, init: RequestInit = {}, verb: 'GET' | 'HEAD' = 'GET') {
  const u = new URL(url);
  const [, , , , skill, file] = u.pathname.split('/');
  const r = await route();
  return (verb === 'GET' ? r.GET : r.HEAD)(new Request(u, init), { params: Promise.resolve({ skill: skill!, file: file! }) });
}

describe('the gallery\'s groups', () => {
  it('places every skill of the library in the function the gallery shows it under, and a new skill by its function\'s words', async () => {
    const lib = await libraryCatalog();
    for (const s of lib.catalog.skills) {
      expect(functionByWords(s.function), `${s.skill}: ${s.function}`).toBe(gallery().skills[s.skill]);
      expect(industryOf(s.industry).emoji, s.industry).not.toBe('🏢');
    }
    const fresh = { skill: 'reconcile-vendor-statements', function: 'Finance (accounts payable)', renamed_from: null };
    expect(functionOf(fresh).id).toBe('finance');
    expect(functionByWords('Procurement and third-party risk')).toBe('procurement-and-supply-chain');
    expect(functionByWords('Hotel operations')).toBe('operations-and-service');
    expect(industryOf('Space and aviation')).toEqual({ id: 'space-and-aviation', name: 'Space and aviation', emoji: '🏢', see: '' });
  });

  it('counts the skills in each industry and function, and orders the skills as the gallery does', async () => {
    const lib = await libraryCatalog();
    const { industries, functions } = groupsOf(lib.catalog);
    expect(industries.map((i) => i.id)).toEqual(gallery().industries.map((i) => i.id));
    expect(industries.reduce((n, i) => n + i.count, 0)).toBe(lib.catalog.skills.length);
    expect(functions).toHaveLength(8);
    expect(functions.reduce((n, f) => n + f.count, 0)).toBe(lib.catalog.skills.length);
    const ordered = inGalleryOrder(lib.catalog.skills);
    expect(ordered.map((s) => s.skill)).toEqual(Object.keys(gallery().skills));
    // A skill the gallery does not show yet comes after its industry's others.
    const extra = { ...ordered[0]!, skill: 'a-new-skill', renamed_from: null };
    const withExtra = inGalleryOrder([extra, ...ordered]);
    const fs = withExtra.filter((s) => industryOf(s.industry).id === industryOf(extra.industry).id);
    expect(fs.at(-1)!.skill).toBe('a-new-skill');
  });

  it('reads the groups from the gallery\'s page', () => {
    const page = '<script>const DATA = {"skills":[{"k":"one","g":"finance","t":"a \\"quoted\\" {brace}"}],"industries":[{"id":"x","n":"X","e":"🏦","c":1,"see":"S"}],'
      + '"functions":[{"id":"finance","n":"Finance","e":"🧮"}],"repo":"r"};\nconst MOVED = {};</script>';
    expect(galleryFromPage(page)).toEqual({ industries: [{ id: 'x', name: 'X', emoji: '🏦', see: 'S' }], functions: [{ id: 'finance', name: 'Finance', emoji: '🧮' }], skills: { one: 'finance' } });
    expect(() => galleryFromPage('<html></html>')).toThrow(/no DATA/);
  });
});

describe('signed links to the library\'s files', () => {
  it('signs one skill\'s file until a whole hour at least twelve hours ahead, and refuses anything changed or late', () => {
    const url = new URL(libraryLink('board-and-committee-papers', 'poster.png', ORIGIN));
    expect(url.pathname).toBe('/api/scenarios/library/board-and-committee-papers/poster.png');
    const exp = Number(url.searchParams.get('exp')), sig = url.searchParams.get('sig')!;
    expect(exp % 3600).toBe(0);
    expect(exp - Date.now() / 1000).toBeGreaterThanOrEqual(12 * 3600);
    expect(verifyLibraryLink('board-and-committee-papers', 'poster.png', exp, sig)).toBe(true);
    expect(verifyLibraryLink('board-and-committee-papers', 'movie.html', exp, sig)).toBe(false);
    expect(verifyLibraryLink('prepare-credit-memo', 'poster.png', exp, sig)).toBe(false);
    expect(verifyLibraryLink('board-and-committee-papers', 'poster.png', exp + 3600, sig)).toBe(false);
    expect(verifyLibraryLink('board-and-committee-papers', 'poster.png', exp, `${sig}x`)).toBe(false);
    expect(verifyLibraryLink('../etc', 'poster.png', exp, sig)).toBe(false);
    expect(verifyLibraryLink('board-and-committee-papers', '../catalog.json', exp, sig)).toBe(false);
    const late = new URL(libraryLink('board-and-committee-papers', 'poster.png', ORIGIN, -2));
    expect(verifyLibraryLink('board-and-committee-papers', 'poster.png', Number(late.searchParams.get('exp')), late.searchParams.get('sig')!)).toBe(false);
  });

  it('serves the file a link names, with no sign-in, to any origin, with the right type and name', async () => {
    const poster = await get(libraryLink('board-and-committee-papers', 'poster.png', ORIGIN));
    expect(poster.status).toBe(200);
    expect(poster.headers.get('content-type')).toBe('image/png');
    expect(poster.headers.get('access-control-allow-origin')).toBe('*');
    expect(poster.headers.get('cache-control')).toBe('private, max-age=3600');
    expect(poster.headers.get('content-disposition')).toMatch(/^inline; filename="board-and-committee-papers-poster\.png"/);
    expect(Buffer.from(await poster.arrayBuffer()).subarray(1, 4).toString()).toBe('PNG');
    // The browser's copy is still good: no body.
    const again = await get(libraryLink('board-and-committee-papers', 'poster.png', ORIGIN), { headers: { 'if-none-match': poster.headers.get('etag')! } });
    expect(again.status).toBe(304);
    const zip = await get(libraryLink('board-and-committee-papers', 'board-and-committee-papers.zip', ORIGIN));
    expect(zip.headers.get('content-type')).toBe('application/zip');
    expect(zip.headers.get('content-disposition')).toMatch(/^attachment; filename="board-and-committee-papers\.zip"/);
    const samples = await get(libraryLink('board-and-committee-papers', 'sample-files.zip', ORIGIN), {}, 'HEAD');
    expect(samples.status).toBe(200);
    expect(samples.headers.get('content-disposition')).toMatch(/^attachment; filename="board-and-committee-papers-sample-files\.zip"/);
    expect(await samples.text()).toBe('');
    // A page is never shown as the Studio: it downloads, and the app reads its text.
    const movie = await get(libraryLink('board-and-committee-papers', 'movie.html', ORIGIN));
    expect(movie.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(movie.headers.get('content-disposition')).toMatch(/^attachment; filename="board-and-committee-papers-movie\.html"/);
    expect(await movie.text()).toContain('id="big"');
    // Fetched from GitHub once each, and kept.
    expect(calls.filter((u) => u.endsWith('/poster.png'))).toHaveLength(1);
  });

  it('refuses a link that was changed or has expired, and has nothing for a file or skill the library does not hold', async () => {
    const good = libraryLink('prepare-credit-memo', 'poster.png', ORIGIN);
    expect((await get(good.replace('sig=', 'sig=x'))).status).toBe(403);
    expect((await get(good.replace('/prepare-credit-memo/', '/board-and-committee-papers/'))).status).toBe(403);
    expect((await get(libraryLink('prepare-credit-memo', 'poster.png', ORIGIN, -1))).status).toBe(403);
    expect((await get(libraryLink('prepare-credit-memo', 'secrets.md', ORIGIN))).status).toBe(404);
    expect((await get(libraryLink('no-such-skill', 'poster.png', ORIGIN))).status).toBe(404);
    const options = (await route()).OPTIONS();
    expect(options.status).toBe(204);
    expect(options.headers.get('access-control-allow-methods')).toBe('GET, HEAD, OPTIONS');
  });

  it('lets a link through a deployed Studio\'s sign-in, as the frame has none, and nothing else under the same path', () => {
    const go = (p: string) => middleware(new NextRequest(`${ORIGIN}${p}`)).headers.get('x-middleware-next');
    const link = new URL(libraryLink('board-and-committee-papers', 'poster.png', ORIGIN));
    const deployed = process.env.STUDIO_DEPLOYMENT;
    process.env.STUDIO_DEPLOYMENT = '1';
    try {
      expect(go(`${link.pathname}${link.search}`)).toBe('1');
      expect(go('/api/scenarios/library/board-and-committee-papers/board-and-committee-papers.zip')).toBe('1');
      for (const p of ['/api/scenarios/library', '/api/scenarios/library/board-and-committee-papers', '/api/scenarios/library/a/b/c', '/api/scenarios/library/../../tree/x']) {
        expect(go(p), p).toBeNull();
      }
    } finally {
      if (deployed === undefined) delete process.env.STUDIO_DEPLOYMENT; else process.env.STUDIO_DEPLOYMENT = deployed;
    }
  });
});

describe('the skills\' files as artifacts', () => {
  it('lists a skill\'s files with their sizes and fingerprints, and delivers each by its ID, an earlier name of the skill too', async () => {
    const files = await libraryArtifacts('prepare-monthly-pnl-variance');
    expect(files.map((f) => f.artifact_id)).toEqual(['skill', 'samples', 'example_output', 'movie', 'what_cowork_did', 'poster', 'readme'].map((k) => `lib_prepare-monthly-pnl-variance__${k}`));
    expect(files[0]).toMatchObject({ kind: 'cowork_skill', file_name: 'prepare-monthly-pnl-variance.zip', mime_type: 'application/zip', workshop_id: '', version: 1 });
    expect(files[1]).toMatchObject({ kind: 'demo_documents', file_name: 'prepare-monthly-pnl-variance-sample-files.zip' });
    const lib = await libraryCatalog();
    const [old, now] = Object.entries(lib.catalog.renamed)[0]!;
    const got = (await libraryArtifact(libraryArtifactId(old, 'movie')))!;
    expect(got.info).toMatchObject({ artifact_id: `lib_${now}__movie`, mime_type: 'text/html', bytes: got.bytes.length });
    expect(got.bytes.toString()).toContain(`Cowork demo: ${now}`);
    for (const id of ['lib_prepare-credit-memo__other', 'lib_no-such-skill__skill', 'lib_..__skill', 'pk_prepare-credit-memo__skill', 'art_0123']) {
      expect(await libraryArtifact(id), id).toBeNull();
    }
    expect(downloadName('x', 'x.zip')).toBe('x.zip');
    expect(downloadName('x', 'poster.png')).toBe('x-poster.png');
  });
});

describe('the views the tools return', () => {
  it('uses published platform tags in Discover and treats untagged references as Cowork, regardless of keywords', async () => {
    const { catalog } = await libraryCatalog();
    const [first, second] = catalog.skills;
    const lib = parseCatalog(JSON.stringify({ ...catalog, skills: [
      { ...first, platform: undefined, summary: 'A Code and Autopilot comparison' },
      { ...second, platform: 'copilot-studio' },
    ] }), 'github');
    expect(discoveryView(lib).skills).toEqual(expect.arrayContaining([
      expect.objectContaining({ skill: first.skill, platform: 'cowork' }),
      expect.objectContaining({ skill: second.skill, platform: 'copilot-studio' }),
    ]));
  });

  it('keeps the full published task, inputs and signed downloads in web discovery', async () => {
    const lib = await libraryCatalog();
    const view = discoveryView(lib);
    const s = lib.bySkill.get('prepare-monthly-pnl-variance')!;
    const found = view.skills.find((item) => item.skill === s.skill)!;
    expect(found.words).toContain(s.persona.toLowerCase());
    expect(found.tasks).toEqual(s.tasks);
    expect(found.inputs).toEqual(s.inputs);
    expect(found.movie).toBe(s.urls.movie);
    expect(view.functions.some((f) => f.id === found.group)).toBe(true);
    expect(view.industries.some((i) => i.id === found.industry)).toBe(true);
    for (const link of Object.values(found.downloads)) {
      const url = new URL(link, ORIGIN);
      expect(url.pathname).toMatch(/^\/api\/scenarios\/library\/prepare-monthly-pnl-variance\/.+\.zip$/);
      expect(verifyLibraryLink(found.skill, url.pathname.split('/').at(-1)!, Number(url.searchParams.get('exp')), url.searchParams.get('sig')!)).toBe(true);
    }
  });

  it('gives the app every skill as a card, under 64 KiB, in the gallery\'s order, with a signed poster', async () => {
    const list = await libraryList(ORIGIN);
    const lib = await libraryCatalog();
    expect(list.meta).toEqual({ skills: lib.catalog.skills.length, industries: 13, functions: 8, movies: lib.catalog.skills.length });
    expect(list.library).toMatchObject({ version: lib.catalog.library_version, source: 'github', gallery: 'https://aka.ms/cowork-scenario-library' });
    expect(Buffer.byteLength(JSON.stringify(list))).toBeLessThan(APP_RESULT_BYTES);
    const first = list.skills[0]!;
    expect(first.skill).toBe(Object.keys(gallery().skills)[0]);
    expect(first).toMatchObject({ industry: 'financial-services', group: gallery().skills[first.skill] });
    expect(first.outputs).not.toContain('What Cowork did');
    const poster = new URL(first.poster);
    expect(verifyLibraryLink(first.skill, 'poster.png', Number(poster.searchParams.get('exp')), poster.searchParams.get('sig')!)).toBe(true);
  });

  it('stays under the limit as the library grows, shortening the cards rather than leaving skills out', async () => {
    const body = JSON.parse(bundledCatalogText()) as { skills: Record<string, unknown>[] };
    const many = { ...body, skills: [0, 1].flatMap((n) => body.skills.map((s) => ({ ...s, skill: `${s.skill as string}-${n}`, summary: `${s.summary as string} `.repeat(3) }))) };
    fakeGithub((url) => (url.endsWith('/catalog.json') ? new Response(JSON.stringify(many)) : undefined));
    forgetLibrary();
    const list = await libraryList(ORIGIN);
    expect(list.skills).toHaveLength(many.skills.length);
    expect(Buffer.byteLength(JSON.stringify(list))).toBeLessThanOrEqual(APP_RESULT_BYTES);
    // The posters' links are then given from the library's files address.
    const poster = new URL(list.skills[0]!.poster.startsWith('http') ? list.skills[0]!.poster : `${list.library.files}${list.skills[0]!.poster}`);
    expect(poster.pathname).toBe(`/api/scenarios/library/${list.skills[0]!.skill}/poster.png`);
  });

  it('finds a skill by its name, an earlier name or its scenario_id, and searches as the gallery does', async () => {
    const lib = await libraryCatalog();
    expect(findSkill(lib, { skill: 'prepare-monthly-pnl-variance' })?.skill).toBe('prepare-monthly-pnl-variance');
    expect(findSkill(lib, { skill: 'client-call-preparation-and-report' })?.skill).toBe('client-call-preparation-and-follow-up');
    expect(findSkill(lib, { scenario_id: 'monthly-p-and-l-variance-commentary' })?.skill).toBe('prepare-monthly-pnl-variance');
    expect(findSkill(lib, { scenario_id: 'board-and-committee-papers' })?.skill).toBe('board-and-committee-papers');
    expect(findSkill(lib, { skill: 'no-such-skill' })).toBeUndefined();
    expect(findSkill(lib, {})).toBeUndefined();
    expect(searchSkills(lib.catalog.skills, 'variance commentary').map((s) => s.skill)).toContain('prepare-monthly-pnl-variance');
    expect(searchSkills(lib.catalog.skills, 'ties out the inputs').length).toBeGreaterThan(0);
    expect(searchSkills(lib.catalog.skills, 'zzz-nothing')).toEqual([]);
  });

  it('shows one skill in full with signed links to every file, and its guide when asked', async () => {
    const lib = await libraryCatalog();
    const s = findSkill(lib, { skill: 'prepare-monthly-pnl-variance' })!;
    const view = await skillView(s, lib, ORIGIN, ['readme']);
    expect(view).toMatchObject({ skill: s.skill, title: s.title, prompt: s.prompt, tasks: s.tasks, industry: { id: 'financial-services', emoji: '🏦' },
      function: { name: s.function, group: { id: 'finance' } }, sample_prompt: `${s.prompt} with the sample files` });
    expect(Object.keys(view.links)).toEqual(['skill', 'samples', 'example_output', 'movie', 'what_cowork_did', 'poster', 'readme']);
    expect(view.links.skill).toContain('/api/scenarios/library/prepare-monthly-pnl-variance/prepare-monthly-pnl-variance.zip?exp=');
    expect(view.readme).toMatch(/^Cowork skill `prepare-monthly-pnl-variance`\./);
    expect(view.add_to_cowork).toContain('Plugins in the left menu, then Add > Upload');
  });

  it('prepares a demo from a skill: the brief\'s inputs and the reference file the workshop pack knows', async () => {
    const lib = await libraryCatalog();
    const s = findSkill(lib, { skill: 'prepare-monthly-pnl-variance' })!;
    const plan = await skillDemoPlan(s, lib, { customer_name: 'Contoso Bank', persona_role: 'Group FP&A lead', notes: 'Close takes nine days.' }, ORIGIN);
    expect(workOf(s)).toBe('Monthly P&L variance commentary');
    expect(plan.brief_inputs).toMatchObject({ process: 'Monthly P&L variance commentary', skill: s.skill, persona: 'Group FP&A lead', tasks: s.tasks, function_group: 'Finance' });
    expect(plan.evidence_file.file_name).toBe('Reference scenario - monthly-p-l-variance-commentary.md');
    expect(plan.evidence_file.file_name).toBe(skillFileName(s));
    expect(plan.evidence_file.content).toMatch(/^# Reference skill: Help me write my monthly P&L variance commentary/);
    expect(plan.evidence_file.content).toContain('## For Contoso Bank');
    expect(plan.evidence_file.content).toContain('## Appendix: the skill\'s guide, as the library publishes it');
    // A skill made since, with no industry scenario behind it, is named by its prompt.
    expect(workOf({ ...s, scenario_id: 'nothing-like-it', title: 'Help me with my supplier statement reconciliation' })).toBe('My supplier statement reconciliation');
  });

  it('reads nothing but the library\'s own repository', async () => {
    await libraryCatalog();
    await libraryArtifacts('prepare-credit-memo', ['poster']);
    expect(calls.every((u) => u.startsWith('https://raw.githubusercontent.com/scadam/cowork-scenario-library/main/'))).toBe(true);
    expect(parseCatalog(bundledCatalogText(), 'bundled').catalog.skills.length).toBeGreaterThan(50);
  });
});
