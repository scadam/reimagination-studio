/** Tests for lib/scenario-library/publish: one pull request on the library's repository, refused unless it can be published, with the reviewer's open points. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildDenyList, vocabulary } from './denylist';
import { libraryUrls } from './format';
import type { LibraryFiles, NewSkill } from './patch';
import { createPromotion, putPromotionFile, type Promotion } from './promotions';
import { FOLDER_FILES, openPointLines, publishBlocker, publishPromotion, PublishRefused, pullRequestBody, pullRequestState, TOKEN_ENV } from './publish';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-publish-'));
delete process.env.STUDIO_STORAGE_ACCOUNT;
delete process.env.STUDIO_SCENARIO_LIBRARY_REPO;
delete process.env.STUDIO_SCENARIO_LIBRARY_BRANCH;

// The library's files are patched by ./patch (tested on the real files in patch.test.ts); here each comes back marked, to follow it.
const patched = vi.fn((files: LibraryFiles, add: NewSkill, today: string) => ({
  catalog: `${files.catalog}+${add.entry.skill}@${today}`, index: `${files.index}+`, readme: `${files.readme}+`, changelog: `${files.changelog}+`, data: {},
}));
vi.mock('./patch', async (original) => ({ ...(await original<typeof import('./patch')>()), patchLibrary: (...a: Parameters<typeof patched>) => patched(...a) }));

const NAME = 'check-supplier-invoice-exceptions';
const TOKEN = 'github_pat_test_never_shown';
function promotion(over: Partial<Promotion> = {}): Promotion {
  const title = 'Help me check supplier invoice exceptions';
  return {
    id: 'p_publishtest01', status: 'ready', createdAt: '2026-12-06T10:00:00.000Z', updatedAt: '2026-12-06T10:30:00.000Z', by: 'Service owner',
    source: { owner: 'a'.repeat(32), workshopId: 'w_sourceworkshop', skillId: 'k_1', skill: 'kestrelmoor-invoice-checks', title: 'Kestrelmoor invoice checks', customer: 'Kestrelmoor Freight Ltd', process: 'Invoices', sample: false, version: 3 },
    steps: [], skill: NAME, group: 'finance', company: 'Contoso Retail Group', person: 'Colin',
    outputs: [{ name: 'Exceptions workbook', kind: 'workbook', text: 'Every exception with its source.' }],
    entry: {
      skill: NAME, scenario_id: NAME, title, prompt: title, prompts: ['Which invoices are on hold?'], industry: 'Retail, consumer and hospitality', function: 'Finance (accounts payable)',
      persona: 'Accounts payable specialist', summary: 'Checks the supplier invoice exceptions queue for an accounts payable specialist.', description: `${title}: checks the queue.`,
      tasks: ['Reads the queue', 'Matches the documents', 'Applies the rules', 'Drafts the replies'], outputs: ['Exceptions workbook', 'What Cowork did'], inputs: ['Invoice queue', 'About these sample files'],
      urls: libraryUrls('https://github.com/scadam/cowork-scenario-library', 'https://scadam.github.io/cowork-scenario-library', NAME), version: '1.1.0', renamed_from: null, movie_length: '1:31',
    },
    gates: {
      scan: { passed: true, terms: 42, files: 23, rounds: 1, findings: [], at: '2026-12-06T10:20:00.000Z' },
      review: { passed: true, model: 'gpt-5.6-sol', rounds: 1, at: '2026-12-06T10:25:00.000Z', identifiable: { answer: 'no', why: '' }, runsOnSamples: { answer: 'yes', why: '' }, asGood: { answer: 'yes', why: '' }, findings: [] },
    },
    movie: { length: '1:31', seconds: 91, at: '2026-12-06T10:28:00.000Z' },
    files: [...FOLDER_FILES(NAME), 'skill-files.json'],
    ...over,
  };
}

type Call = { method: string; url: string; body?: Record<string, unknown>; headers: Record<string, string> };
/** The base branch's catalogue: another skill has meanwhile taken the promotion's scenario id. */
const CATALOG = JSON.stringify({ skills: [{ skill: 'another-skill', scenario_id: NAME }], renamed: {} });
/** The branch of the open pull request an earlier publication went into. */
const OPEN_BRANCH = 'library/update-20261214-100000';
const BRANCH = /^library\/update-\d{8}-\d{6}$/;
/** A stand-in for GitHub's REST API that records every call; `merged` says when pull request 61 reads as merged (after the branch moved). */
function github(o: { branchTaken?: boolean; pullTaken?: boolean; pullRefused?: boolean; held?: string[]; mergedAfterPush?: boolean; catalog?: string } = {}) {
  const calls: Call[] = [];
  let blobs = 0;
  let pushed = false;
  const f = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const headers = init.headers as Record<string, string>;
    const body = init.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined;
    calls.push({ method, url, body, headers });
    const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
    const p = new URL(url).pathname;
    if (method === 'GET' && p.endsWith('/git/ref/heads/main')) return json({ object: { sha: 'base-sha' } });
    if (method === 'GET' && p.endsWith(`/git/ref/heads/${OPEN_BRANCH}`)) return json({ object: { sha: 'open-head' } });
    if (method === 'GET' && p.endsWith('/git/trees/open-head')) return json({ tree: (o.held ?? []).map((path, i) => ({ path, type: 'blob', sha: `held-${i + 1}` })) });
    if (method === 'GET' && p.endsWith('/git/commits/base-sha')) return json({ tree: { sha: 'base-tree' } });
    if (method === 'GET' && p.includes('/contents/')) return new Response(p.endsWith('/catalog.json') ? o.catalog ?? CATALOG : `<${p.split('/contents/')[1]}>`);
    if (method === 'GET' && p.endsWith('/pulls/61')) return json(o.mergedAfterPush && pushed ? { state: 'closed', merged: true } : { state: 'open', merged: false });
    if (method === 'PATCH' && p.endsWith('/pulls/61')) return json({ number: 61 });
    if (method === 'POST' && p.endsWith('/git/blobs')) return json({ sha: `blob-${++blobs}` }, 201);
    if (method === 'POST' && p.endsWith('/git/trees')) return json({ sha: 'new-tree' }, 201);
    if (method === 'POST' && p.endsWith('/git/commits')) return json({ sha: 'new-commit' }, 201);
    if (method === 'POST' && p.endsWith('/git/refs')) return o.branchTaken ? json({ message: 'Reference already exists' }, 422) : json({ ref: 'x' }, 201);
    if (method === 'PATCH' && p.includes('/git/refs/heads/')) { pushed = true; return json({ ref: 'x' }); }
    if (method === 'DELETE' && p.includes('/git/refs/heads/')) return new Response(null, { status: 204 });
    if (method === 'POST' && p.endsWith('/pulls') && o.pullRefused) return json({ message: 'Resource not accessible by personal access token' }, 403);
    if (method === 'POST' && p.endsWith('/pulls')) return o.pullTaken ? json({ message: 'A pull request already exists' }, 422) : json({ number: 62, html_url: 'https://github.com/scadam/cowork-scenario-library/pull/62' }, 201);
    if (method === 'GET' && p.endsWith('/pulls')) return json([{ number: 58, html_url: 'https://github.com/scadam/cowork-scenario-library/pull/58' }]);
    return json({ message: 'Not Found' }, 404);
  });
  return { f: f as unknown as typeof fetch, calls };
}

beforeAll(async () => {
  await createPromotion(promotion());
  for (const file of FOLDER_FILES(NAME)) await putPromotionFile('p_publishtest01', file, Buffer.from(`bytes of ${file}`));
});
afterEach(() => { delete process.env[TOKEN_ENV]; patched.mockClear(); });

describe('publishing a promotion', () => {
  it('is refused unless gate 1 passed, gate 2 found it safe and running, the movie exists and the token is set, and then calls nothing', async () => {
    const { f, calls } = github();
    expect(publishBlocker(promotion())).toBe('token');
    await expect(publishPromotion(promotion(), { fetch: f })).rejects.toThrow(PublishRefused);
    process.env[TOKEN_ENV] = TOKEN;
    expect(publishBlocker(promotion())).toBeNull();
    const failedScan = promotion({ gates: { ...promotion().gates, scan: { ...promotion().gates.scan!, passed: false } } });
    const failedReview = promotion({ gates: { ...promotion().gates, review: { ...promotion().gates.review!, passed: false } } });
    const improving = promotion({ improving: { round: 1, at: '2026-12-06T10:40:00.000Z', jobId: 'w_sourceworkshop~job' } });
    for (const [p, reason] of [[failedScan, 'scan'], [failedReview, 'review'], [promotion({ movie: undefined }), 'movie'], [promotion({ status: 'running' }), 'running'], [improving, 'running'], [promotion({ status: 'failed' }), 'failed']] as const) {
      expect(publishBlocker(p)).toBe(reason);
      await expect(publishPromotion(p, { fetch: f })).rejects.toMatchObject({ reason });
    }
    // A review from a previous release can have passed despite a mandatory finding.
    const advised = promotion({ gates: { ...promotion().gates, review: { ...promotion().gates.review!, asGood: { answer: 'no', why: 'Thinner checks.' }, findings: [{ severity: 'must', area: 'quality', file: 'SKILL.md', issue: 'Thinner checks.', fix: 'Add two.' }] } } });
    expect(publishBlocker(advised)).toBe('review');
    await expect(publishPromotion(advised, { fetch: f })).rejects.toMatchObject({ reason: 'review' });
    expect(calls).toHaveLength(0);
  });

  it('lists the reviewer\'s quality points in the pull request, leaving out any that names the source and every safety or running point', () => {
    const deny = buildDenyList({ customer: 'Kestrelmoor Freight Ltd' }, vocabulary([]));
    const review = {
      ...promotion().gates.review!, asGood: { answer: 'no' as const, why: 'The checks are\nthinner than the library skill\'s.' },
      findings: [
        { severity: 'should' as const, area: 'quality' as const, file: 'references/rules.md', issue: 'Name the owner of each step, as @someone would.', fix: 'Add a column.' },
        { severity: 'must' as const, area: 'quality' as const, file: 'SKILL.md', issue: 'Step 6 builds from a second file it never checks.', fix: 'Check the model it builds from.' },
        { severity: 'should' as const, area: 'quality' as const, file: 'SKILL.md', issue: 'Kestrelmoor\'s pack did this better.', fix: '' },
        { severity: 'should' as const, area: 'safety' as const, file: 'assets/sample-files.json', issue: 'The cut-off reads like the source workshop\'s.', fix: 'Change it.' },
        { severity: 'should' as const, area: 'runs' as const, file: 'SKILL.md', issue: 'Say which sheet opens first.', fix: 'Say it.' },
      ],
    };
    const p = promotion({ gates: { ...promotion().gates, review } });
    expect(openPointLines(p, deny)).toEqual([
      '- Not yet as good as the library\'s skills: The checks are thinner than the library skill\'s.',
      '- **SKILL.md** (must): Step 6 builds from a second file it never checks. Suggested fix: Check the model it builds from.',
      '- **references/rules.md** (should): Name the owner of each step, as @\u200Bsomeone would. Suggested fix: Add a column.',
      '- 1 more point was left out here because it names something from the workshop the skill came from.',
    ]);
    // Without the deny-list nothing the reviewer wrote is published, only how many points there are.
    expect(openPointLines(p, undefined)).toEqual(['- The reviewer left 4 open points on its quality, kept with the promotion in Reimagination Studio.']);
    const body = pullRequestBody(p, deny);
    expect(body).toContain('### Reviewer\'s open points');
    expect(body).toContain('Is it as good as the library\'s skills: not yet (see the open points).');
    expect(body).not.toMatch(/kestrelmoor|cut-off|which sheet/i);
    expect(pullRequestBody(promotion(), deny)).toContain('### Reviewer\'s open points\n\nNone.');
  });

  it('makes one branch, one commit of the skill\'s folder and the four library files, and a pull request saying how it was checked', async () => {
    process.env[TOKEN_ENV] = TOKEN;
    const { f, calls } = github();
    const pr = await publishPromotion(promotion(), { fetch: f, today: '2026-12-07' });
    expect(pr).toMatchObject({ number: 62, url: 'https://github.com/scadam/cowork-scenario-library/pull/62', branch: expect.stringMatching(BRANCH), state: 'open' });
    const repo = 'https://api.github.com/repos/scadam/cowork-scenario-library';
    expect(calls.map((c) => `${c.method} ${c.url.replace(repo, '')}`)).toEqual([
      'GET /git/ref/heads/main', 'GET /git/commits/base-sha',
      'GET /contents/catalog.json?ref=base-sha', 'GET /contents/index.html?ref=base-sha', 'GET /contents/README.md?ref=base-sha', 'GET /contents/CHANGELOG.md?ref=base-sha',
      ...Array(11).fill('POST /git/blobs'), 'POST /git/trees', 'POST /git/commits', 'POST /git/refs', 'POST /pulls',
    ]);
    // The token is sent to GitHub only, and the library's files are read raw.
    expect(calls.every((c) => c.headers.authorization === `Bearer ${TOKEN}`)).toBe(true);
    expect(calls.filter((c) => c.url.includes('/contents/')).every((c) => c.headers.accept === 'application/vnd.github.raw+json')).toBe(true);
    // The patch is made from the files as they are on the base branch, for this skill (with a scenario id no one has), today.
    expect(patched).toHaveBeenCalledWith({ catalog: CATALOG, index: '<index.html>', readme: '<README.md>', changelog: '<CHANGELOG.md>' },
      expect.objectContaining({ group: 'finance', entry: expect.objectContaining({ skill: NAME, scenario_id: `${NAME}-2` }) }), '2026-12-07');
    const blobs = calls.filter((c) => c.url.endsWith('/git/blobs')).map((c) => Buffer.from(String(c.body!.content), 'base64').toString());
    expect(blobs).toEqual([...FOLDER_FILES(NAME).map((file) => `bytes of ${file}`), `${CATALOG}+${NAME}@2026-12-07`, '<index.html>+', '<README.md>+', '<CHANGELOG.md>+']);
    const tree = calls.find((c) => c.url.endsWith('/git/trees'))!.body as { base_tree: string; tree: { path: string; mode: string; sha: string }[] };
    expect(tree.base_tree).toBe('base-tree');
    expect(tree.tree.map((t) => t.path)).toEqual([...FOLDER_FILES(NAME).map((file) => `skills/${NAME}/${file}`), 'catalog.json', 'index.html', 'README.md', 'CHANGELOG.md']);
    expect(tree.tree.every((t, i) => t.mode === '100644' && t.sha === `blob-${i + 1}`)).toBe(true);
    expect(calls.find((c) => c.url.endsWith('/git/commits'))!.body).toMatchObject({ tree: 'new-tree', parents: ['base-sha'], message: expect.stringMatching(new RegExp(`^Add ${NAME}: Help me check supplier invoice exceptions`)) });
    expect(calls.find((c) => c.url.endsWith('/git/refs'))!.body).toEqual({ ref: `refs/heads/${pr.branch}`, sha: 'new-commit' });
    const pull = calls.find((c) => c.url.endsWith('/pulls'))!.body as { title: string; head: string; base: string; body: string };
    expect(pull).toMatchObject({ title: `Add ${NAME}: Help me check supplier invoice exceptions`, head: pr.branch, base: 'main' });
    expect(pull.body).toContain('### How it was checked');
    expect(pull.body).toContain('for 42 terms');
    expect(pull.body).toContain('gate 2, gpt-5.6-sol');
    expect(pull.body).toContain('### Reviewer\'s open points');
    // The pull request is public: nothing in it names the organisation, the workshop or who promoted it.
    for (const secret of ['Kestrelmoor', 'kestrelmoor-invoice-checks', 'Service owner', 'w_sourceworkshop']) expect(JSON.stringify(calls.map((c) => c.body ?? null))).not.toContain(secret);
  });

  it('moves a branch left by an earlier attempt, and returns the pull request already open for it', async () => {
    process.env[TOKEN_ENV] = TOKEN;
    const { f, calls } = github({ branchTaken: true, pullTaken: true });
    const pr = await publishPromotion(promotion(), { fetch: f });
    expect(pr.number).toBe(58);
    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({ url: expect.stringContaining(`/git/refs/heads/${pr.branch}`), body: { sha: 'new-commit', force: true } });
    expect(calls.at(-1)!.url).toContain(`/pulls?head=${encodeURIComponent(`scadam:${pr.branch}`)}&state=open`);
  });

  it('says what GitHub refused without ever showing the token', async () => {
    process.env[TOKEN_ENV] = TOKEN;
    const f = vi.fn(async () => new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 })) as unknown as typeof fetch;
    const error = await publishPromotion(promotion(), { fetch: f }).catch((e: Error) => e);
    expect((error as Error).message).toContain('401');
    expect((error as Error).message).not.toContain(TOKEN);
  });

  it('deletes its branch again when GitHub will not open the pull request, and says what the token needs', async () => {
    process.env[TOKEN_ENV] = TOKEN;
    const { f, calls } = github({ pullRefused: true });
    const error = await publishPromotion(promotion(), { fetch: f }).catch((e: Error) => e);
    expect((error as Error).message).toBe('GitHub would not let the Studio open the pull request: the library\'s token needs "Pull requests: Read and write" on scadam/cowork-scenario-library. Nothing was published.');
    const branch = String((calls.find((c) => c.url.endsWith('/git/refs'))!.body as { ref: string }).ref).replace('refs/heads/', '');
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE', url: expect.stringContaining(`/git/refs/heads/${branch}`) });
  });

  it('never adds a skill the library already has: refused as published when it is this one, and by its name when it is another', async () => {
    process.env[TOKEN_ENV] = TOKEN;
    const library = (title: string) => JSON.stringify({ skills: [{ skill: NAME, scenario_id: NAME, title }], renamed: {} });
    const same = github({ catalog: library(promotion().entry!.title) });
    await expect(publishPromotion(promotion(), { fetch: same.f })).rejects.toMatchObject({ reason: 'published' });
    const other = github({ catalog: library('Help me with something else') });
    await expect(publishPromotion(promotion(), { fetch: other.f })).rejects.toThrow(`The library already has a skill called ${NAME}.`);
    expect([...same.calls, ...other.calls].some((c) => c.method !== 'GET')).toBe(false);
  });

  it('reads whether the pull request is open, merged or closed', async () => {
    const answer = (value: object) => vi.fn(async () => new Response(JSON.stringify(value))) as unknown as typeof fetch;
    const pr = { number: 61, url: 'u', branch: 'b', state: 'open' as const, checkedAt: '' };
    expect(await pullRequestState(pr, answer({ state: 'closed', merged: true }))).toBe('merged');
    expect(await pullRequestState(pr, answer({ state: 'closed', merged: false }))).toBe('closed');
    expect(await pullRequestState(pr, answer({ state: 'open' }))).toBe('open');
  });

  it('puts a second publication into the one open pull request, made again on main with both skills, so it always merges cleanly', async () => {
    process.env[TOKEN_ENV] = TOKEN;
    const OTHER = 'reconcile-supplier-statements';
    const otherFiles = FOLDER_FILES(OTHER).map((file) => `skills/${OTHER}/${file}`);
    const base = promotion();
    const joined = promotion({
      id: 'p_publishtest02', status: 'published', skill: OTHER, publishedAt: '2026-12-14T10:00:00.000Z',
      entry: { ...base.entry!, skill: OTHER, scenario_id: OTHER, title: 'Help me reconcile supplier statements', prompt: 'Help me reconcile supplier statements' },
      pr: { number: 61, url: 'https://github.com/scadam/cowork-scenario-library/pull/61', branch: OPEN_BRANCH, state: 'open', checkedAt: '2026-12-14T10:00:00.000Z' },
    });
    await createPromotion(joined);
    try {
      const { f, calls } = github({ held: otherFiles });
      const pr = await publishPromotion(promotion(), { fetch: f, today: '2026-12-14' });
      expect(pr).toMatchObject({ number: 61, branch: OPEN_BRANCH, state: 'open' });
      // Both skills are applied in the order they joined, the second to the files the first made.
      expect(patched.mock.calls.map((c) => c[1].entry.skill)).toEqual([OTHER, NAME]);
      expect(patched.mock.calls[1]![0].catalog).toBe(`${CATALOG}+${OTHER}@2026-12-14`);
      // The first skill's files are taken from the open branch; only the new skill's and the four library files are uploaded.
      const tree = calls.find((c) => c.url.endsWith('/git/trees'))!.body as { tree: { path: string; sha: string }[] };
      expect(tree.tree.filter((t) => t.path.startsWith(`skills/${OTHER}/`)).map((t) => t.sha)).toEqual(otherFiles.map((_, i) => `held-${i + 1}`));
      expect(calls.filter((c) => c.url.endsWith('/git/blobs'))).toHaveLength(FOLDER_FILES(NAME).length + 4);
      expect(calls.find((c) => c.url.endsWith('/git/commits'))!.body).toMatchObject({ parents: ['base-sha'] });
      // The open pull request's branch moves to the new commit, and its title and description name both.
      expect(calls.find((c) => c.method === 'PATCH' && c.url.includes('/git/refs/heads/'))).toMatchObject({ url: expect.stringContaining(OPEN_BRANCH), body: { sha: 'new-commit', force: true } });
      const update = calls.find((c) => c.method === 'PATCH' && c.url.endsWith('/pulls/61'))!.body as { title: string; body: string };
      expect(update.title).toBe(`Add 2 skills: ${OTHER}, ${NAME}`);
      expect(update.body).toContain('This pull request adds 2 skills to the library.');
      expect(update.body).toContain('## Help me reconcile supplier statements');
      expect(update.body).toContain('## Help me check supplier invoice exceptions');
      expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/pulls'))).toBe(false);

      // Merged while the skill was being added: it goes into a new pull request of its own, made on main as it is then.
      patched.mockClear();
      const late = github({ held: otherFiles, mergedAfterPush: true });
      const fresh = await publishPromotion(promotion(), { fetch: late.f, today: '2026-12-14' });
      expect(fresh).toMatchObject({ number: 62, branch: expect.stringMatching(BRANCH) });
      expect(patched.mock.calls.at(-1)![0].catalog).toBe(CATALOG);
      expect(late.calls.find((c) => c.method === 'POST' && c.url.endsWith('/pulls'))!.body).toMatchObject({ title: `Add ${NAME}: Help me check supplier invoice exceptions` });
    } finally {
      const { deletePromotion } = await import('./promotions');
      await deletePromotion('p_publishtest02');
    }
  });
});
