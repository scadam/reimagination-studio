import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { shortenedNote } from '../evidence';
import { CATALOGS, cookieLocale, tFor } from './catalogs';
import { languageInstruction, LOCALES, type Locale } from './locales';
import { localizeError, localizeNote } from './messages';
import { enGB } from './messages/en-GB';
import { translate } from './translate';

const PLURAL = /\.(zero|one|two|few|many|other)$/;
const source = enGB as Record<string, string>;
const bases = new Set(Object.keys(source).map((k) => k.replace(PLURAL, '')));
const pluralBases = new Set(Object.keys(source).filter((k) => k.endsWith('.other')).map((k) => k.replace(PLURAL, '')));
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
/** English variants only override what differs; every other language has every message. */
const FULL: Locale[] = ['fr-FR', 'fr-CA', 'es-ES', 'de-DE', 'it-IT', 'nl-NL', 'ja-JP', 'ko-KR', 'zh-CN', 'he-IL', 'ar-AE'];

describe('catalogues', () => {
  for (const { code } of LOCALES) {
    if (code === 'en-GB') continue;
    const catalog = CATALOGS[code] as Record<string, string>;

    it(`${code} has only known keys, with the same placeholders`, () => {
      for (const [key, value] of Object.entries(catalog)) {
        const base = key.replace(PLURAL, '');
        expect(bases.has(base) || source[key] !== undefined, `${code}: unknown key ${key}`).toBe(true);
        expect(typeof value === 'string' && value.trim().length > 0, `${code}: empty ${key}`).toBe(true);
        const english = source[key] ?? source[`${base}.other`];
        // A plural form may leave out {count} ("un fichier"), but never adds a placeholder English does not have.
        const allowed = new Set(placeholders(english));
        for (const p of placeholders(value)) expect(allowed.has(p), `${code}: ${key} has an unknown placeholder {${p}}`).toBe(true);
        if (!pluralBases.has(base)) expect(placeholders(value), `${code}: ${key} placeholders`).toEqual(placeholders(english));
      }
    });

    if (FULL.includes(code)) {
      it(`${code} translates every message, with the plural forms the language needs`, () => {
        const categories = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
        for (const base of bases) {
          if (pluralBases.has(base)) {
            expect(catalog[`${base}.other`], `${code}: missing ${base}.other`).toBeTruthy();
            if (categories.includes('one')) expect(catalog[`${base}.one`], `${code}: missing ${base}.one`).toBeTruthy();
          } else {
            expect(catalog[base], `${code}: missing ${base}`).toBeTruthy();
          }
        }
      });

      it(`${code} is actually translated`, () => {
        const same = Object.keys(source).filter((k) => catalog[k] === source[k] && /[a-z]{4,}/.test(source[k]));
        expect(same.length / Object.keys(source).length, `${code}: still English: ${same.slice(0, 12).join(', ')}`).toBeLessThan(0.08);
      });
    }
  }

  it('every literal key used in the code exists', () => {
    const root = path.resolve(import.meta.dirname, '..', '..');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && !p.includes(`${path.sep}messages${path.sep}`)) files.push(p);
      }
    };
    walk(root);
    const missing: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/\b(?:t|rich|say|L|tr|english|add)\(\s*(?:'(?:error|warning)',\s*)?'([a-z][\w-]*\.[\w.-]+)'/g)) {
        if (!bases.has(m[1]) && source[m[1]] === undefined) missing.push(`${path.relative(root, file)}: ${m[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe('translate', () => {
  it('picks plural forms and formats numbers for the language', () => {
    expect(translate({}, 'en-GB', 'skills.files', { count: 1 })).toBe('1 file');
    expect(translate({}, 'en-GB', 'skills.files', { count: 1200 })).toBe('1,200 files');
    expect(tFor('fr-FR')('skills.files', { count: 1200 })).toContain('1\u202f200');
    expect(tFor('ja-JP')('skills.files', { count: 3 })).toContain('3');
    expect(tFor('ko-KR')('skills.files', { count: 1200 })).toContain('1,200');
    expect(tFor('de-DE')('skills.files', { count: 1200 })).toContain('1.200');
    // Italian (like French and Spanish) has a "many" form for round millions: it falls back to "other".
    expect(tFor('it-IT')('skills.files', { count: 1_000_000 })).toBe(tFor('it-IT')('skills.files', { count: 2 }).replace('2', '1.000.000'));
  });

  it('falls back to English (UK) for anything a catalogue leaves out', () => {
    expect(tFor('en-AU')('tab.case')).toBe('Case');
  });

  it('reads the language cookie', () => {
    expect(cookieLocale('a=1; studio-locale=ja-JP; b=2')).toBe('ja-JP');
    expect(cookieLocale('studio-locale=xx-YY')).toBeUndefined();
  });
});

describe('messages from the server', () => {
  it('translates movie progress and errors without changing filenames or plural counts', () => {
    const fr = tFor('fr-FR');
    expect(localizeNote('Drawing the movie for the deck (42%)', fr)).toBe(fr('job.production.filmPercent', { percent: 42 }));
    expect(localizeNote('Saving the movie', fr)).toBe(fr('job.savingFilm'));
    expect(localizeError('Choose a style for the movie.', fr)).toBe(fr('error.filmStyle'));
    for (const locale of ['en-GB', 'en-US', 'en-AU'] as const) {
      const t = tFor(locale);
      expect(localizeNote('Reading film.mp4', t)).toBe('Reading film.mp4');
      expect(t('admin.impact.c.handedOver', {
        films: t('admin.impact.c.films', { count: 2 }), decks: t('admin.impact.c.decks', { count: 1 }),
      })).toBe('2 movies and 1 deck handed over');
    }
  });

  it('translates known errors and progress notes, keeping their values', () => {
    const fr = tFor('fr-FR');
    expect(localizeError('Unknown run.', fr)).toBe(fr('error.unknownRun'));
    expect(localizeError('report.pdf is larger than the 25 MB limit.', fr)).toContain('report.pdf');
    expect(localizeError('Request failed (502).', fr)).toContain('502');
    expect(localizeNote('Writing references/rules.md', fr)).toContain('references/rules.md');
    expect(localizeNote('Fixing 1 problem in the views', tFor('en-GB'))).toBe('Fixing 1 problem in the views');
    // The note that a run's evidence was shortened to fit its model, made by the same function the runs use.
    const note = shortenedNote('grok-4.7', ['ledger.xlsx', 'notes.md']);
    expect(localizeNote(note, tFor('en-GB'))).toBe(note);
    expect(localizeNote(note, tFor('de-DE'))).toBe(tFor('de-DE')('job.evidenceShortened', { model: 'grok-4.7', files: 'ledger.xlsx and notes.md' }));
  });

  it('leaves unknown text as it is', () => {
    expect(localizeError('Something nobody planned for', tFor('zh-CN'))).toBe('Something nobody planned for');
  });
});

describe('language instruction', () => {
  it('names the language and keeps machine names in English', () => {
    const text = languageInstruction('ja-JP');
    expect(text).toContain('Japanese');
    expect(text).toMatch(/tool and argument names/);
    expect(languageInstruction('en-US')).toContain('American English');
    expect(languageInstruction('de-DE')).toMatch(/German.*„Sie“/s);
    expect(languageInstruction('it-IT')).toContain('Italian');
    expect(languageInstruction('ko-KR')).toMatch(/Korean.*합니다체/s);
  });
});
