/**
 * One thing a person did in the studio, as it is written to the usage log. Events carry the person's name and email, the action,
 * the workshop id and timings; never evidence, prompts or outputs.
 */
export type UsageEvent = {
  t: string;
  /** Storage partition (stable per person). */
  u: string;
  e: string;
  n: string;
  a: string;
  w?: string;
  d?: string;
  ms?: number;
  ok?: boolean;
  err?: string;
  k?: number;
  /** The workspace (storage partition) the action was taken in, when a service owner worked in a colleague's workspace. */
  o?: string;
};

/*
 * The kind of work each action in the log counts under, in the order the Activity tab lists them: a person's way through a workshop,
 * then the Studio used through the Cowork plugin, then the service owners' own work. `run.<kind>` is a run of that kind ending
 * (lib/jobs.ts). The first rule that matches wins, so a person starting accounts from a library scenario counts under Setup, not with
 * the owners' work on the library. An action no rule knows counts as Other until it is given its place here.
 */
const CATEGORY: Array<[RegExp, string]> = [
  [/^visit$/, 'Visits'],
  // Organisations, processes and workshops made, changed or started from the library; the goal and plans of the engagement; the plugin a
  // person sets up in their own Cowork.
  [/^(customer|process|workshop|tree|sample|import|plugin|pack)\.|^library\.personalise$|^run\.(import|brief|personalise)$/, 'Setup'],
  [/^evidence\.|^run\.media$/, 'Evidence'],
  [/^run\.analyse$/, 'Analyse'],
  [/^run\.adjust$|^case\.|^question\./, 'Case'],
  [/^run\.server$|^server\.|^mcp\./, 'Demo servers'],
  [/^run\.(forge|refine)|^skill\./, 'Skills'],
  // What is made to show or hand over: the demo's design, film and walkthrough, the deck, the demo pack, the plugins and every download.
  [/^demo\.|^export\.|^files\.|^launchpad\.|^run\.(deck|produce|kit|film|film-[a-z]+|walkthrough|export)$/, 'Exports'],
  [/^connector\.call$/, 'Cowork'],
  [/^admin\.|^library\.|^run\.library/, 'Service owners'],
];
/** The kinds of work, in the order the Activity tab lists them, Other last. */
export const CATEGORIES = [...new Set(CATEGORY.map(([, category]) => category)), 'Other'];
/** The kind of work an action counts under in the Activity tab: one of CATEGORIES. */
export const categoryOf = (action: string) => CATEGORY.find(([re]) => re.test(action))?.[1] ?? 'Other';

/** Things the studio does on its own account (a Cowork demo calling a demo server), as opposed to a person at the screen. */
export const byPerson = (e: UsageEvent) => e.a !== 'visit' && e.a !== 'mcp.call';

/** Handing the work on: a Cowork plugin, a Copilot Studio bundle, a workshop pack or the deck. */
export const isHandoff = (action: string) => /^export\.(plugin|studio|factory)$/.test(action);
/** A hand-off or a download of the deck: either takes a workshop to the shared stage. */
export const isShared = (action: string) => isHandoff(action) || action === 'export.deck';
