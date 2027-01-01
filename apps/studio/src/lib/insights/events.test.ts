import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { labels } from '@/components/admin/format';
import { tFor } from '@/lib/i18n/catalogs';
import { isKey } from '@/lib/i18n/translate';
import { CATEGORIES, categoryOf } from './events';

const src = path.resolve(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(path.join(src, file), 'utf8');
const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const full = path.join(dir, e.name);
  if (e.isDirectory()) return sources(full);
  return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [full] : [];
});

/**
 * Everything the Studio writes to the usage log, read from its code: the actions named in calls to track(), a run of each kind
 * startJob() is given (the Cowork connector's included), and the names put together at run time: the downloads of the export route
 * and of the browser, and the changes to the tree of organisations, processes and workshops.
 */
function logged(): { actions: string[]; kinds: string[] } {
  const actions = new Set<string>(), kinds = new Set<string>();
  for (const file of sources(src)) {
    const code = readFileSync(file, 'utf8');
    for (const m of code.matchAll(/\btrack\([^;]*?'(visit|[a-z]+(?:\.[a-z0-9-]+)+)'/g)) actions.add(m[1]);
    for (const m of code.matchAll(/\bstartJob\([^,;]+,\s*'([a-z][a-z-]*)'/g)) kinds.add(m[1]);
  }
  for (const m of read('lib/studio-mcp/jobs.ts').match(/STUDIO_KIND[^{]*\{([^}]*)\}/)![1].matchAll(/'([a-z-]+)'/g)) kinds.add(m[1]);
  for (const m of read('app/api/workshops/[id]/export/route.ts').matchAll(/kind === '([a-z-]+)'/g)) actions.add(`export.${m[1]}`);
  for (const m of read('app/api/track/route.ts').matchAll(/'(export\.[a-z-]+)'/g)) actions.add(m[1]);
  for (const thing of ['customer', 'process', 'workshop']) for (const change of ['create', 'delete']) actions.add(`${thing}.${change}`);
  for (const thing of ['customer', 'process']) actions.add(`${thing}.edit`);
  for (const kind of kinds) actions.add(`run.${kind}`);
  return { actions: [...actions].sort(), kinds: [...kinds].sort() };
}

describe('the kind of work each action in the log counts under', () => {
  const { actions, kinds } = logged();

  it('reads what the Studio logs from its code', () => {
    expect(actions).toEqual(expect.arrayContaining(['visit', 'connector.call', 'mcp.call', 'evidence.upload', 'export.cmr-app', 'export.diagram-png', 'customer.edit', 'admin.endpoint', 'library.publish']));
    expect(kinds).toEqual(expect.arrayContaining(['analyse', 'brief', 'film-theme', 'kit', 'media', 'produce', 'export', 'personalise', 'library', 'library-publish']));
  });

  it('puts everything the Studio logs under a kind of work, so that nothing it knows lands in Other', () => {
    expect(actions.filter((a) => categoryOf(a) === 'Other')).toEqual([]);
    expect(categoryOf('something.new')).toBe('Other');
  });

  it('names every kind of work, action and run on the Activity tab, never by its id', () => {
    const L = labels(tFor('en-GB'));
    expect(CATEGORIES.filter((c) => !isKey(`admin.cat.${c}`))).toEqual([]);
    expect(actions.filter((a) => L.action(a) === a)).toEqual([]);
    expect(kinds.filter((k) => L.kind(k) === k)).toEqual([]);
    // A run with no label of its own as an action is named after its kind; one with its own keeps it.
    expect(L.action('run.kit')).toBe(L.kind('kit'));
    expect(L.action('run.forge')).toBe('Skill created');
  });

  it('counts the Studio used through Cowork, and the service owners’ own work, apart from the field’s', () => {
    expect(categoryOf('connector.call')).toBe('Cowork');
    for (const a of ['admin.endpoint', 'admin.workspace', 'library.promote', 'library.publish', 'run.library', 'run.library-movie']) expect(categoryOf(a), a).toBe('Service owners');
    // A person starting accounts from a library scenario is the field's work.
    expect(categoryOf('library.personalise')).toBe('Setup');
    expect(categoryOf('run.personalise')).toBe('Setup');
  });

  it('puts the demo, its film, recordings, downloads and plans where a person looks for them', () => {
    for (const a of ['run.kit', 'run.film', 'run.film-edit', 'run.film-theme', 'run.film-language', 'run.produce', 'run.deck', 'run.export', 'export.film', 'export.documents', 'files.download', 'launchpad.download']) {
      expect(categoryOf(a), a).toBe('Exports');
    }
    expect(categoryOf('run.media')).toBe('Evidence');
    for (const a of ['run.brief', 'pack.engagement', 'pack.position', 'pack.pilot', 'pack.review', 'workshop.move', 'customer.delete', 'plugin.download', 'tree.reorder']) {
      expect(categoryOf(a), a).toBe('Setup');
    }
    expect(categoryOf('mcp.call')).toBe('Demo servers');
    expect(categoryOf('skill.routing')).toBe('Skills');
  });
});
