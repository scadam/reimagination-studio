import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { LOCALES } from '../i18n/locales';
import { FILM_UI, FILM_UI_EN, FILM_UI_IDS, filmReplacements, localiseEngine, type FilmLocale } from './localise';

/**
 * The film engine's own words in every language but English, checked against the engine file itself: each language's engine still
 * compiles, holds every translation, and keeps none of the English it replaced.
 */
const ENGINE = readFileSync(path.resolve(import.meta.dirname, '../../../../../config/scenarios/app/film-engine.js'), 'utf8');
const FILM_LOCALES = Object.keys(FILM_UI) as FilmLocale[];
const ENGLISH = FILM_UI_EN as Record<string, string>;
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const js = (s: string) => s.replace(/[\\']/g, '\\$&');
/** The ways the engine's source can hold words: as they are, escaped for HTML, in a single-quoted string, or both. */
const forms = (s: string) => [s, html(s), js(s), js(html(s))];

describe('the film engine in other languages', () => {
  it('has a table for every language but English, each with every id, filled in and with the same placeholders', () => {
    expect([...FILM_LOCALES].sort()).toEqual(LOCALES.map((l) => l.code).filter((c) => !c.startsWith('en-')).sort());
    expect(new Set(FILM_UI_IDS).size).toBe(FILM_UI_IDS.length);
    expect(Object.keys(FILM_UI_EN)).toEqual([...FILM_UI_IDS]);
    for (const locale of FILM_LOCALES) {
      expect(Object.keys(FILM_UI[locale]).sort(), locale).toEqual([...FILM_UI_IDS].sort());
      for (const id of FILM_UI_IDS) {
        const text = FILM_UI[locale][id];
        expect(typeof text === 'string' && text.trim() !== '', `${locale} ${id} is empty`).toBe(true);
        expect(placeholders(text), `${locale} ${id}`).toEqual(placeholders(ENGLISH[id]));
      }
    }
  });

  it('leaves the engine as it is in English', () => {
    for (const { code } of LOCALES.filter((l) => l.code.startsWith('en-'))) expect(localiseEngine(ENGINE, code), code).toBe(ENGINE);
  });

  for (const locale of FILM_LOCALES) {
    it(`${locale}: compiles, and holds every translation and none of the English it replaced`, () => {
      const out = localiseEngine(ENGINE, locale);
      expect(() => new Script(out, { filename: `film-engine.${locale}.js` })).not.toThrow();
      expect(out).not.toMatch(/(?<!\$)\{(decider|n|count)\}/);
      for (const id of FILM_UI_IDS) {
        for (const piece of FILM_UI[locale][id].split(/\{\w+\}/).filter(Boolean)) {
          expect(forms(piece).some((f) => out.includes(f)), `${locale} ${id}: ${piece}`).toBe(true);
        }
      }
      for (const { find, replace } of filmReplacements(locale)) {
        if (replace !== find) expect(out.includes(find), `${locale} still has ${find}`).toBe(false);
      }
      // Whatever the replacements are: no phrase of the engine's own is left in English where the language has words of its own.
      for (const id of FILM_UI_IDS) {
        const english = ENGLISH[id], own = FILM_UI[locale][id];
        if (!english.includes(' ') || english.includes('{') || own.includes(english)) continue;
        for (const f of forms(english)) expect(out.includes(f), `${locale} still has ${f}`).toBe(false);
      }
    });
  }

  it('shows the goal in the language while the spec keeps its English value', () => {
    const out = localiseEngine(ENGINE, 'de-DE');
    expect(out).toContain("['increase revenue', 'Umsatz steigern'], ['reduce costs', 'Kosten senken'], ['manage risks', 'Risiken managen']");
    expect(out).toContain(".get(String(SPEC.goal || '').toLowerCase()) || SPEC.goal || '').toUpperCase())");
  });

  it('writes the sentence about sending in each language, not the English with the words swapped', () => {
    expect(localiseEngine(ENGINE, 'fr-FR')).toContain('Envoyé à\u00a0: ${esc(s.decider)}');
    expect(localiseEngine(ENGINE, 'ja-JP')).toContain('${esc(s.decider)}に送信しました');
    expect(localiseEngine(ENGINE, 'de-DE')).not.toContain('low(s.decider)');
  });

  it('fails loudly, naming the text, when the engine has changed', () => {
    expect(() => localiseEngine(ENGINE.replace('>Reading<', '>Looking<'), 'de-DE')).toThrow(/readlab.*Reading.* 0 times, not 1/);
    expect(() => localiseEngine(`${ENGINE}\n// <b>To:</b>`, 'ja-JP')).toThrow(/<b>To:<\/b>.* 2 times, not 1/);
  });
});
