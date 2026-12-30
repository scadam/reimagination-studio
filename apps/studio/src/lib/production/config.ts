import { existsSync } from 'node:fs';
import path from 'node:path';

/**
 * Making demo packs on the server: how many a person may make a day, and where the fonts the films are drawn with are installed. The
 * film itself needs a Chromium and ffmpeg (./binaries.ts) and the sound kit in config/film.
 */
export type ProductionConfig = {
  /** Demo packs a person may make a day (each draws a film for some minutes). */
  dailyRuns: number;
};

const num = (v: string | undefined, fallback: number, lo: number, hi: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v?.trim() ? Math.min(hi, Math.max(lo, n)) : fallback;
};

/** The settings from the environment: STUDIO_PRODUCTION_DAILY_RUNS, the demo packs a person may make a day (10 unless set; 1 to 50). */
export function productionConfig(env: NodeJS.ProcessEnv = process.env): ProductionConfig {
  return { dailyRuns: num(env.STUDIO_PRODUCTION_DAILY_RUNS, 10, 1, 50) };
}

/** The full Rubik and Noto fonts the films are drawn with: installed in the image, or named for development. */
export function fontDir(): string | null {
  const dir = process.env.STUDIO_FONT_DIR?.trim() || '/usr/share/fonts/truetype/studio';
  return existsSync(path.join(dir, 'NotoSans-Regular.ttf')) ? dir : null;
}