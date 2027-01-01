import type { Progress } from '../copilot/run';
import { serialise } from '../data';
import { libraryRepo } from './catalog';
import { scan, type DenyList } from './denylist';
import { scenarioIdFor } from './format';
import { patchLibrary, type LibraryFiles, type NewSkill } from './patch';
import { getPromotionFile, listPromotions, type Promotion, type PullRequest } from './promotions';
import type { LibraryCatalog } from './types';

/**
 * Publishing a promoted skill into the library's repository (libraryRepo(): STUDIO_SCENARIO_LIBRARY_REPO and its branch), with GitHub's
 * REST API and the token in STUDIO_SCENARIO_LIBRARY_TOKEN (a fine-grained token with Contents and Pull requests read and write on that
 * repository only). Every publication goes into the Studio's one open pull request: one commit, made with the Git Data API on the base
 * branch as it is now, adds skills/<name>/ for every skill in it and updates catalog.json, index.html, README.md and CHANGELOG.md for
 * them, so it always merges cleanly (two pull requests changing those files could never both merge); a new pull request is opened when
 * none is open. Its description says what each skill does, how it was checked and the reviewer's open points on its quality, for the
 * maintainer to weigh at merge. The token is read on the server only and never logged or sent to a browser. Nothing is published unless
 * gate 1 passed, gate 2 found it safe and running on its sample files, and the movie exists, and never a skill the library already has.
 * When GitHub will not open the pull request (a token that cannot write pull requests), the branch just pushed is deleted again and the
 * publication fails saying what the token needs. Once the pull request is merged, the live library shows the skills within ten minutes
 * (lib/scenario-library/catalog.ts).
 */

/** The environment variable that holds the token publishing uses. */
export const TOKEN_ENV = 'STUDIO_SCENARIO_LIBRARY_TOKEN';
const token = () => process.env[TOKEN_ENV]?.trim() || undefined;
/** Whether the Studio has a token to publish with. */
export const publishingConfigured = () => Boolean(token());

/** Why a promotion cannot be published now: still running, failed, a gate not passed, no movie, already published, or no token. */
export type Blocker = 'running' | 'failed' | 'scan' | 'review' | 'movie' | 'published' | 'token';
/** A publication the Studio refuses, and why. */
export class PublishRefused extends Error {
  constructor(readonly reason: Blocker) { super(REFUSALS[reason]); }
}
const REFUSALS: Record<Blocker, string> = {
  running: 'The promotion is still working. Wait for it to finish.',
  failed: 'The promotion failed, so it cannot be published.',
  scan: 'The scan for anything that identifies the organisation has not passed, so it cannot be published.',
  review: 'Resolve the mandatory review findings and run a fresh review before publishing.',
  movie: 'There is no movie yet: make the movie first.',
  published: 'This promotion is already published.',
  token: `Publishing needs a GitHub token in ${TOKEN_ENV}.`,
};

/** The files of a skill's folder in the library; all of them are published. */
export const FOLDER_FILES = (skill: string) => [`${skill}.zip`, 'sample-files.zip', 'example-output.zip', 'movie.html', 'poster.png', 'what-cowork-did.html', 'README.md'];

/**
 * What stops a promotion being published now, or null when nothing does: it must be ready (not working on an improvement), gate 1
 * passed, gate 2 found it safe and running on its sample files alone, no mandatory findings, the movie made and the token set.
 */
export function publishBlocker(p: Promotion): Blocker | null {
  if (p.status === 'published' || p.pr) return 'published';
  if (p.status === 'running' || p.improving) return 'running';
  if (p.status === 'failed') return 'failed';
  if (!p.gates.scan?.passed) return 'scan';
  if (!p.gates.review?.passed || p.gates.review.findings.some((f) => f.severity === 'must')) return 'review';
  if (!p.movie || !p.files.includes('movie.html') || !p.files.includes('poster.png')) return 'movie';
  if (!publishingConfigured()) return 'token';
  return null;
}

type Fetch = typeof fetch;
/** A request GitHub refused: its status and GitHub's own message, never the token. */
export class GithubApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

/** A call to GitHub's REST API with the token: JSON back, or the raw text of a file when `raw`. */
async function gh<T>(f: Fetch, method: string, path: string, body?: unknown, raw = false): Promise<T> {
  const res = await f(`https://api.github.com${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token()}`,
      accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'reimagination-studio',
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    const said = await res.json().catch(() => ({})) as { message?: string };
    throw new GithubApiError(res.status, `GitHub answered ${res.status} to ${method} ${path.split('?')[0]}${said.message ? `: ${said.message}` : ''}.`);
  }
  if (res.status === 204) return undefined as T;
  return (raw ? await res.text() : await res.json()) as T;
}

/** What GitHub refusing to open the pull request means: the token can push the branch but not write pull requests. */
const pullsRefused = (repo: string) =>
  `GitHub would not let the Studio open the pull request: the library's token needs "Pull requests: Read and write" on ${repo}. Nothing was published.`;

/** A model's sentence on one line for the pull request, with no @mention that would notify anyone on GitHub. */
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim().replace(/@(?=[A-Za-z0-9])/g, '@\u200B');
/** The most open points the pull request lists. */
const MOST_POINTS = 12;

/**
 * The reviewer's open points on the skill's quality, as the pull request lists them: that it is not yet as good as the library's
 * skills, when the reviewer said so, then each quality finding, the musts first. The pull request is public: a point that names anything
 * on the deny-list, or any address, link or telephone number the library does not use, is left out and only counted, and without the
 * deny-list none is listed.
 */
export function openPointLines(p: Promotion, deny: DenyList | undefined): string[] {
  const review = p.gates.review;
  if (!review) return [];
  const points = [
    ...(review.asGood.answer === 'no' ? [`Not yet as good as the library's skills: ${oneLine(review.asGood.why) || 'no reason given'}`] : []),
    ...review.findings.filter((f) => f.area === 'quality').sort((a, b) => Number(b.severity === 'must') - Number(a.severity === 'must'))
      .map((f) => `**${oneLine(f.file)}** (${f.severity}): ${oneLine(f.issue)}${f.fix.trim() ? ` Suggested fix: ${oneLine(f.fix)}` : ''}`),
  ];
  if (!points.length) return [];
  if (!deny) return [`- The reviewer left ${points.length} open ${points.length === 1 ? 'point' : 'points'} on its quality, kept with the promotion in Reimagination Studio.`];
  const safe = points.filter((text) => !scan([{ path: 'open point', text }], deny).length);
  const left = points.length - safe.length;
  return [
    ...safe.slice(0, MOST_POINTS).map((text) => `- ${text}`),
    ...(safe.length > MOST_POINTS ? [`- And ${safe.length - MOST_POINTS} more.`] : []),
    ...(left ? [`- ${left} more ${left === 1 ? 'point was' : 'points were'} left out here because ${left === 1 ? 'it names' : 'they name'} something from the workshop the skill came from.`] : []),
  ];
}

/**
 * The pull request's description: what the skill does, for whom, how it was checked, and the reviewer's open points on its quality.
 * Nothing in it comes from the organisation.
 */
export function pullRequestBody(p: Promotion, deny?: DenyList): string {
  const e = p.entry!;
  const gate1 = p.gates.scan!;
  const review = p.gates.review!;
  const points = openPointLines(p, deny);
  return [
    `## ${e.title}`,
    '',
    e.summary,
    '',
    '| | |',
    '|---|---|',
    `| Who it is for | ${e.persona} |`,
    `| Industry | ${e.industry} |`,
    `| Function | ${e.function} |`,
    `| Four tasks | ${e.tasks.join(' → ')} |`,
    `| What you get | ${e.outputs.join(' · ')} |`,
    `| Movie | ${p.movie?.length ?? e.movie_length} |`,
    '',
    '### How it was checked',
    '',
    `- **Nothing that identifies the organisation (gate 1).** A deterministic scan of every text file of the skill, its sample files, its pack model and the files its example run built, for ${gate1.terms} terms that could tell where it came from (names, account identifiers, people, email addresses, domains, host names and brand colours), case-insensitive and by whole word, and for any email address, link or telephone number: nothing found${gate1.rounds ? ` after ${gate1.rounds} ${gate1.rounds === 1 ? 'round' : 'rounds'} of fixes` : ''}.`,
    `- **A second model's review (gate 2, ${review.model}).** Could anyone tell which organisation or project it came from: no. Does it run on its sample files alone: yes. Is it as good as the library's skills: ${review.asGood.answer === 'yes' ? 'yes' : 'not yet (see the open points)'}.`,
    '- **Built by the kit.** The sample files and the example output were built with the kit\'s own scripts (`scripts/sample_files.py` and `scripts/cwkit.py`), and the skill passes the Studio\'s package checks for Cowork.',
    '- **The movie** was made by the Studio\'s movie generator from the real cards and files of the example run.',
    '',
    '### Reviewer\'s open points',
    '',
    ...(points.length ? ['Advisory points for the maintainer to weigh before merging:', '', ...points] : ['None.']),
    '',
    'Promoted from a workshop with Reimagination Studio. Once merged, the gallery and the scenarios app in Cowork show the skill within ten minutes.',
    '',
  ].join('\n');
}

/** The skill as the library's files add it: its entry, its business function and its outputs with their kinds. */
const newSkill = (p: Promotion): NewSkill => ({ entry: p.entry!, group: p.group!, outputs: p.outputs ?? [] });

/**
 * The branches of the library's one open pull request from the Studio. Every pull request changes the same four files (the catalogue,
 * the gallery, the README and the changelog), so two open at once could never both merge: each publication joins the one that is
 * open, made again on the base branch as it is now, and a new one is opened only when none is.
 */
const BATCH = 'library/update-';
/** A pull request's description stays well within GitHub's limit of 65,536 characters. */
const MOST_BODY = 60_000;
type TreeEntry = { path: string; mode: '100644'; type: 'blob'; sha: string };
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const clip = (text: string, most: number) => (text.length <= most ? text : `${text.slice(0, most - 1)}…`);

/** The pull request's title: the skill, or how many skills and their names. */
function titleOf(members: Promotion[]): string {
  return members.length === 1 ? `Add ${members[0]!.skill}: ${members[0]!.entry!.title}` : clip(`Add ${members.length} skills: ${members.map((m) => m.skill).join(', ')}`, 200);
}

/** The description of a pull request with several skills: each one's own, or, if that is too long, a line for each. */
function bodyOf(members: Promotion[], deny: (DenyList | undefined)[], branch: string): string {
  if (members.length === 1) return pullRequestBody(members[0]!, deny[0]);
  const intro = `This pull request adds ${members.length} skills to the library. Each publication from Reimagination Studio joins it, and it is made again on ${branch} each time, so it always merges cleanly. Merge it to publish them all.\n`;
  const full = [intro, ...members.map((m, i) => pullRequestBody(m, deny[i]))].join('\n---\n\n');
  if (full.length <= MOST_BODY) return full;
  return [intro, ...members.map((m) => `- **${m.entry!.title}** (\`${m.skill}\`): ${m.entry!.summary}`), '',
    'Each skill passed both gates: nothing that identifies the organisation, and a second model\'s review. Their open points are kept with each promotion in Reimagination Studio.', ''].join('\n');
}

/** The promotion's deny-list, which keeps the organisation out of the public description. */
const denyOf = (p: Promotion) => getPromotionFile(p.id, 'deny.json').then((b) => (b ? JSON.parse(b.toString('utf8')) as DenyList : undefined)).catch(() => undefined);

/**
 * The open pull request earlier publications went into, with the promotions in it in the order they joined; none when GitHub no
 * longer has it open.
 */
async function openBatch(p: Promotion, f: Fetch): Promise<{ pr: PullRequest; members: Promotion[] } | undefined> {
  const joined = (await listPromotions()).filter((x) => x.id !== p.id && x.status === 'published' && x.pr?.state === 'open' && x.pr.branch.startsWith(BATCH));
  if (!joined.length) return undefined;
  const number = Math.max(...joined.map((x) => x.pr!.number));
  const members = joined.filter((x) => x.pr!.number === number).sort((a, b) => (a.publishedAt ?? '').localeCompare(b.publishedAt ?? ''));
  if (await pullRequestState(members[0]!.pr!, f) !== 'open') return undefined;
  return { pr: members[0]!.pr!, members };
}

/** The files a branch already holds in skills/, by path, so that a skill's files are not uploaded again. */
async function heldFiles(f: Fetch, repo: string, branch: string): Promise<Map<string, string>> {
  const ref = await gh<{ object: { sha: string } }>(f, 'GET', `/repos/${repo}/git/ref/heads/${branch}`);
  const tree = await gh<{ tree: { path: string; type: string; sha: string }[] }>(f, 'GET', `/repos/${repo}/git/trees/${ref.object.sha}?recursive=1`);
  return new Map(tree.tree.filter((t) => t.type === 'blob' && t.path.startsWith('skills/')).map((t) => [t.path, t.sha]));
}

/**
 * Publishes a promotion into the library's one open pull request from the Studio: one commit on the base branch as it is now, adding
 * the folder of every skill in it and updating the catalogue, the gallery, the README and the changelog for them, so the pull request
 * always merges cleanly; a new pull request is opened when none is open. One publication at a time.
 */
export async function publishPromotion(p: Promotion, o: { fetch?: Fetch; today?: string; say?: Progress } = {}): Promise<PullRequest> {
  const blocker = publishBlocker(p);
  if (blocker) throw new PublishRefused(blocker);
  return serialise('library-publish', () => publishInto(p, o, false));
}

async function publishInto(p: Promotion, o: { fetch?: Fetch; today?: string; say?: Progress }, fresh: boolean): Promise<PullRequest> {
  const f = o.fetch ?? fetch;
  const say = o.say ?? (() => undefined);
  const today = o.today ?? new Date().toISOString().slice(0, 10);
  const { repo, branch } = libraryRepo();

  const open = fresh ? undefined : await openBatch(p, f);
  const members = [...(open?.members ?? []), p];
  say('Reading the library');
  const base = await gh<{ object: { sha: string } }>(f, 'GET', `/repos/${repo}/git/ref/heads/${branch}`);
  const commit = await gh<{ tree: { sha: string } }>(f, 'GET', `/repos/${repo}/git/commits/${base.object.sha}`);
  const read = (path: string) => gh<string>(f, 'GET', `/repos/${repo}/contents/${path}?ref=${base.object.sha}`, undefined, true);
  const [catalog, index, readme, changelog] = await Promise.all([read('catalog.json'), read('index.html'), read('README.md'), read('CHANGELOG.md')]);
  const live = JSON.parse(catalog) as LibraryCatalog;
  // A skill the library already has is never added again: this promotion's own (merged by hand from its branch), or another's name.
  const there = live.skills.find((s) => s.skill === p.skill);
  if (there) throw there.title === p.entry?.title ? new PublishRefused('published') : new Error(`The library already has a skill called ${p.skill}.`);
  const ids = new Set([...live.skills.flatMap((s) => [s.skill, s.scenario_id]), ...Object.keys(live.renamed ?? {})]);
  const held = open ? await heldFiles(f, repo, open.pr.branch) : new Map<string, string>();

  say('Uploading the files');
  let files: LibraryFiles = { catalog, index, readme, changelog };
  const tree: TreeEntry[] = [];
  for (const m of members) {
    const add = newSkill(m);
    // A scenario id another skill has taken since the promotion is made new, from the same words.
    if (ids.has(add.entry.scenario_id)) add.entry = { ...add.entry, scenario_id: scenarioIdFor(add.entry.title, ids) };
    ids.add(add.entry.skill);
    ids.add(add.entry.scenario_id);
    const next = patchLibrary(files, add, today);
    files = { catalog: next.catalog, index: next.index, readme: next.readme, changelog: next.changelog };
    for (const file of FOLDER_FILES(m.skill!)) {
      const path = `skills/${m.skill}/${file}`;
      let sha = m === p ? undefined : held.get(path);
      if (!sha) {
        const bytes = await getPromotionFile(m.id, file);
        if (!bytes) throw new Error(`${file} is missing from the promotion of ${m.skill}.`);
        sha = (await gh<{ sha: string }>(f, 'POST', `/repos/${repo}/git/blobs`, { content: bytes.toString('base64'), encoding: 'base64' })).sha;
      }
      tree.push({ path, mode: '100644', type: 'blob', sha });
    }
  }
  for (const [path, text] of [['catalog.json', files.catalog], ['index.html', files.index], ['README.md', files.readme], ['CHANGELOG.md', files.changelog]] as const) {
    const blob = await gh<{ sha: string }>(f, 'POST', `/repos/${repo}/git/blobs`, { content: Buffer.from(text, 'utf8').toString('base64'), encoding: 'base64' });
    tree.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const made = await gh<{ sha: string }>(f, 'POST', `/repos/${repo}/git/trees`, { base_tree: commit.tree.sha, tree });
  const title = titleOf(members);
  const next = await gh<{ sha: string }>(f, 'POST', `/repos/${repo}/git/commits`, {
    message: `${title}\n\nPromoted from ${members.length === 1 ? 'a workshop' : 'workshops'} with Reimagination Studio.`, tree: made.sha, parents: [base.object.sha],
  });
  // The open points are checked against each promotion's deny-list before they go into the public description.
  const body = bodyOf(members, await Promise.all(members.map(denyOf)), branch);

  say('Opening the pull request');
  if (open) {
    await gh(f, 'PATCH', `/repos/${repo}/git/refs/heads/${open.pr.branch}`, { sha: next.sha, force: true });
    // Merged or closed meanwhile: the skill goes into a new pull request, made on the base branch as it is then.
    const now = await gh<{ state?: string; merged?: boolean }>(f, 'GET', `/repos/${repo}/pulls/${open.pr.number}`);
    if (now.state !== 'open' || now.merged) return publishInto(p, o, true);
    await gh(f, 'PATCH', `/repos/${repo}/pulls/${open.pr.number}`, { title, body });
    return { ...open.pr, state: 'open', checkedAt: new Date().toISOString() };
  }
  const head = `${BATCH}${stamp()}`;
  try {
    await gh(f, 'POST', `/repos/${repo}/git/refs`, { ref: `refs/heads/${head}`, sha: next.sha });
  } catch (error) {
    if (!(error instanceof GithubApiError) || error.status !== 422) throw error;
    await gh(f, 'PATCH', `/repos/${repo}/git/refs/heads/${head}`, { sha: next.sha, force: true });
  }
  const pr = await gh<{ number: number; html_url: string }>(f, 'POST', `/repos/${repo}/pulls`, { title, head, base: branch, body, maintainer_can_modify: true })
    .catch(async (error: unknown) => {
      const found = error instanceof GithubApiError && error.status === 422
        ? (await gh<{ number: number; html_url: string }[]>(f, 'GET', `/repos/${repo}/pulls?head=${encodeURIComponent(`${repo.split('/')[0]}:${head}`)}&state=open`))[0]
        : undefined;
      if (found) return found;
      // A branch without its pull request is only in the way: the next publication starts again on the base branch.
      await gh(f, 'DELETE', `/repos/${repo}/git/refs/heads/${head}`).catch(() => undefined);
      throw error instanceof GithubApiError && error.status === 403 ? new GithubApiError(403, pullsRefused(repo)) : error;
    });
  return { number: pr.number, url: pr.html_url, branch: head, state: 'open', checkedAt: new Date().toISOString() };
}

/** A pull request's state as GitHub has it now: open, merged or closed. Works without a token too, the repository being public. */
export async function pullRequestState(pr: PullRequest, f: Fetch = fetch): Promise<PullRequest['state']> {
  const { repo } = libraryRepo();
  const res = await f(`https://api.github.com/repos/${repo}/pulls/${pr.number}`, {
    headers: { accept: 'application/vnd.github+json', 'user-agent': 'reimagination-studio', 'x-github-api-version': '2022-11-28', ...(token() ? { authorization: `Bearer ${token()}` } : {}) },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new GithubApiError(res.status, `GitHub answered ${res.status} for pull request ${pr.number}.`);
  const data = await res.json() as { state?: string; merged?: boolean; merged_at?: string | null };
  return data.merged || data.merged_at ? 'merged' : data.state === 'closed' ? 'closed' : 'open';
}
