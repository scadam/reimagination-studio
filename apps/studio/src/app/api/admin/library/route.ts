import { isAdmin, isLibraryPromoter, libraryPromoterNames } from '@/lib/analytics';
import { requireGithub } from '@/lib/github';
import { api, BadRequest, body } from '@/lib/http';
import { AccessError, actorOf, type User } from '@/lib/identity/session';
import { publicJob } from '@/lib/jobs';
import { libraryCatalog, libraryRepo, type LoadedLibrary } from '@/lib/scenario-library/catalog';
import { MOST_MEMBERS, promotionsFor, promotionView, startPromotion, type SkillPick } from '@/lib/scenario-library/promote';
import { publishingConfigured } from '@/lib/scenario-library/publish';

export const dynamic = 'force-dynamic';

const owner = (user: User) => { if (!isAdmin(user)) throw new AccessError(403, 'not-an-admin'); };

/** The live library as the admin page shows it: its version, how many skills, where the catalogue came from and when, and its links. */
const libraryView = (lib: LoadedLibrary) => ({
  version: lib.catalog.library_version, skills: lib.catalog.skills.length, generated: lib.catalog.generated, source: lib.source, fetchedAt: lib.fetchedAt,
  repository: `https://github.com/${libraryRepo().repo}`, gallery: 'https://aka.ms/cowork-scenario-library',
});

/** A skill as the page names it (its workspace, workshop and name), trimmed; null when any of the three is missing or not text. */
function pickOf(value: unknown): SkillPick | null {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const [space, workshopId, skill] = [v.owner, v.workshopId, v.skill].map((x) => (typeof x === 'string' ? x.trim() : ''));
  return space && workshopId && skill ? { owner: space, workshopId, skill } : null;
}

/** The other skills of a group promoted with its lead, best first: at most MOST_MEMBERS, each named once, none of them the lead. */
function membersOf(value: unknown, lead: SkillPick): SkillPick[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new BadRequest('Send the group\'s other skills as a list.');
  if (value.length > MOST_MEMBERS) throw new BadRequest(`A promotion takes at most ${MOST_MEMBERS + 1} skills: the lead and ${MOST_MEMBERS} more.`);
  const key = (s: SkillPick) => `${s.owner}/${s.workshopId}/${s.skill}`;
  const seen = new Set([key(lead)]);
  return value.map((item) => {
    const pick = pickOf(item);
    if (!pick) throw new BadRequest('Name each of the group\'s skills by its workspace, workshop and skill.');
    if (key(pick) === key(lead)) throw new BadRequest('The lead skill is also listed among the others.');
    if (seen.has(key(pick))) throw new BadRequest('A skill is in the group twice.');
    seen.add(key(pick));
    return pick;
  });
}

/**
 * For the service owners: the live scenario library, whether publishing is set up (never the token), every promotion, newest first,
 * and whether this service owner is one of the library's promoters (who may change it), with the promoters' names.
 */
export const GET = api(async (user) => {
  owner(user);
  const [lib, promotions] = await Promise.all([libraryCatalog(), promotionsFor(user)]);
  return {
    library: libraryView(lib), publishing: publishingConfigured(), promotions: promotions.map(promotionView),
    canPromote: isLibraryPromoter(user), promoters: libraryPromoterNames(),
  };
});

/**
 * For the service owners: read the library and the promotions' open pull requests again now (refresh), or, for the library's
 * promoters only, start a promotion (promote) of a workshop's Cowork skill, alone or as the lead of a group of skills alike with up to
 * seven others (`members`, best first), written as one generic skill.
 */
export const POST = api(async (user, request) => {
  owner(user);
  const input = await body<{ action?: unknown; owner?: unknown; workshopId?: unknown; skill?: unknown; members?: unknown }>(request);
  if (input.action === 'refresh') {
    const [lib] = await Promise.all([libraryCatalog({ refresh: true }), promotionsFor(user, { recheck: true })]);
    return { library: libraryView(lib) };
  }
  if (input.action === 'promote') {
    if (!isLibraryPromoter(user)) throw new AccessError(403, 'not-a-promoter');
    const lead = pickOf(input);
    if (!lead) throw new BadRequest('Choose a skill to promote.');
    const members = membersOf(input.members, lead);
    await requireGithub(actorOf(user));
    const { promotion, job } = await startPromotion(user, { ...lead, members });
    return { promotion: promotionView(promotion), job: publicJob(job) };
  }
  throw new BadRequest('Say what to do: refresh or promote.');
});
