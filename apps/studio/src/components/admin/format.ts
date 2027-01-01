import { isKey, type T } from '@/lib/i18n/translate';
import type { Kind, Stage } from '@/lib/insights/types';

/** One colour for each stage, so the funnel, the dots and the chips read as the same thing. */
export const STAGE_COLOUR: Record<Stage, string> = { started: '#A6BED2', evidence: '#73869D', analysed: '#2464B4', refined: '#1356A0', built: '#154885', shared: '#447FA2' };
/** The badge colour of each kind of organisation: real, demo, sample, or still to decide. */
export const KIND_TONE = { real: 'green', demo: 'peach', sample: 'gray', review: 'amber' } as const satisfies Record<Kind, string>;

/**
 * One cell of a CSV file. People type organisation and person names, so a text that a spreadsheet would read as a formula
 * ("=HYPERLINK(…)", "+1", "-1", "@SUM(…)", or one that starts with a tab or a line break) is made plain text with a leading
 * apostrophe, and the file can be opened without anything in it running.
 */
export function csvCell(value: string | number): string {
  const text = String(value);
  const plain = typeof value === 'string' && /^[\t\r]|^\s*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${plain.replace(/"/g, '""')}"`;
}

/** Labels for the usage view: categories, actions, run kinds and stages come from the server as stable English ids. */
export function labels(t: T) {
  const lookup = (prefix: string, id: string) => { const key = `${prefix}${id}`; return isKey(key) ? t(key) : id; };
  return {
    category: (id: string) => lookup('admin.cat.', id),
    // A run (`run.<kind>`) with no action label of its own is named as its kind is in the table of runs.
    action: (id: string) => {
      if (id === 'demo.rehearsed') return t('field.rehearsed');
      if (id === 'demo.shown') return t('field.shown');
      const own = `admin.action.${id}`, kind = `admin.kind.${id.slice(4)}`;
      if (isKey(own)) return t(own);
      return id.startsWith('run.') && isKey(kind) ? t(kind) : id;
    },
    kind: (id: string) => lookup('admin.kind.', id),
    stage: (id: string) => lookup('admin.stage.', id),
    stageHint: (id: string) => lookup('admin.stageHint.', id),
    who: (id: string) => lookup('admin.who.', id),
    complexity: (id: string) => lookup('case.complexity.', id),
    constraint: (id: string) => lookup('case.constraint.', id),
    goal: (id: string) => lookup('case.goal.', id),
    duration: (ms?: number | null) => (ms == null ? '—' : ms < 60_000 ? t('admin.seconds', { n: Math.round(ms / 1000) }) : t('admin.minutes', { n: Number((ms / 60_000).toFixed(ms < 600_000 ? 1 : 0)) })),
    ago: (iso: string) => {
      const s = (Date.now() - Date.parse(iso)) / 1000;
      if (s < 90) return t('admin.justNow');
      if (s < 3600) return t('admin.minAgo', { n: Math.round(s / 60) });
      if (s < 86_400) return t('admin.hAgo', { n: Math.round(s / 3600) });
      return t('admin.dAgo', { n: Math.round(s / 86_400) });
    },
    /** Why an organisation is counted as it is: a reason the studio knows by its code, or the model's own words. */
    why: (by: string, reason?: string) => {
      if (by === 'manual') return t('admin.why.manual');
      if (by === 'sample') return t('admin.why.sample');
      if (by === 'name') return reason === 'fictional' ? t('admin.why.fictional') : t('admin.why.placeholder');
      if (reason?.startsWith('hint:')) return t('admin.why.hint', { word: reason.slice(5) });
      return reason || t('admin.why.none');
    },
  };
}
