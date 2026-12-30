import { FILM_THEMES, type DemoKit, type FilmTheme } from '../model';
import type { ACCENTS, MUSIC } from './film-spec';

/*
 * The film's style, as the person chooses it on the Demo tab: executive (calm and measured), presales (lively, for a first meeting) or
 * story (dramatic). A style sets what the engine draws and plays without the model (the music, the accent colour, the backdrop and how
 * fast the narrator speaks), so a change of style shows at once; the narration's words take its tone when they are next written (a
 * design, a change to the film, a language version). The motif stays the design's: its labels are written for it. A customer with a
 * brand of their own sees their colours in place of the style's accent (lib/film/brand.ts); the rest of the style stays.
 */

/** What each style sets: the music, the accent colour and backdrop, the narrator's pace, and the tone the narration is written in. */
export const THEME_LOOK: Record<FilmTheme, { music: (typeof MUSIC)[number]; accent: (typeof ACCENTS)[number]; bg: number; rate: number; tone: string }> = {
  // The narrator's pace of every film before there were styles (lib/voice BASE_RATE), so that their recorded lines are used again.
  executive: { music: 'calm', accent: 'blue', bg: 1, rate: 1.04, tone: 'calm and measured, for senior leaders: short, factual sentences that lead with the outcome and its figure' },
  presales: { music: 'uplifting', accent: 'blue', bg: 0, rate: 1.1, tone: 'lively and energetic, for a first meeting with the customer: short, vivid sentences with momentum, in the words their people use every day' },
  story: { music: 'dramatic', accent: 'blue', bg: 2, rate: 1, tone: 'dramatic, told as a story: the strain of today\'s work, the turn when Cowork takes it on, and the relief of the result' },
};

/** Whether a value names a style. */
export const isTheme = (v: unknown): v is FilmTheme => (FILM_THEMES as readonly unknown[]).includes(v);

/** The film's style: the one the person chose, executive until they choose one. */
export const themeOf = (kit?: Pick<DemoKit, 'theme'> | null): FilmTheme => (kit?.theme && isTheme(kit.theme) ? kit.theme : 'executive');

/** The film's spec with a style's music, accent colour and backdrop; its words and everything else as they were. */
export function withTheme<T extends Record<string, unknown>>(film: T, theme: FilmTheme): T {
  const { music, accent, bg } = THEME_LOOK[theme];
  return { ...film, music, accent, bg };
}

/** Whether the film's spec already has the style's music, accent colour and backdrop. */
export function hasTheme(film: Record<string, unknown>, theme: FilmTheme): boolean {
  const { music, accent, bg } = THEME_LOOK[theme];
  return film.music === music && film.accent === accent && film.bg === bg;
}

/** What a model that writes the narration is told about its tone. */
export function toneText(theme: FilmTheme): string {
  return `The narration's tone (the ${theme} style): ${THEME_LOOK[theme].tone}. Keep it plain and true: no hype, no exclamation marks, no claims beyond the case.`;
}
