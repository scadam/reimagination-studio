import type { Browser, Page } from 'playwright-core';
import { chromiumPath } from '../production/binaries';
import { fileViews, type Shrink } from './movie-files';
import { conversation, endCard, moviePage, outputFiles, questionCard, sourcePops, stepsList, titleCard, type PageParts } from './movie-page';
import { readFacts, writeScript } from './movie-script';
import { buildTimeline, movieClock, type Timeline, type TimelineInput } from './movie-timeline';
import type { Movie, MovieSource } from './types';

/**
 * The movie of a skill promoted into the Copilot Cowork scenario library: one self-contained page in the library's own player (its
 * style, engine and screens, config/scenario-library/movie), a re-created screen recording of Cowork running the skill on its sample
 * files, with its poster and its length. The words come from the skill's own files (./movie-script.ts), its cards are drawn as the
 * library draws them (./movie-cards.ts), its output files are drawn from the files themselves (./movie-files.ts), and the page is
 * laid out in headless Chromium to measure the cards before the timeline is written (./movie-timeline.ts). The same files always
 * make the same movie: there is no clock or chance in what is written.
 */

/** The largest movie the library takes, in bytes. */
export const MAX_MOVIE_BYTES = 1_500_000;
/** The player's stage, in pixels. */
const STAGE = { width: 1920, height: 1080 };
/** The poster's size, in pixels (the stage at two thirds). */
const POSTER = { width: 1280, height: 720 };

/** A picture made small for the movie as the library makes them: about one pixel a point, in a palette of colours. */
const shrinkWith = (scale: number): Shrink => async (bytes, widthPt) => {
  const sharp = (await import('sharp')).default;
  const meta = await sharp(bytes).metadata();
  const width = Math.max(16, Math.min(meta.width ?? 480, Math.round(Math.min(480, widthPt) * scale)));
  const png = await sharp(bytes).resize({ width, withoutEnlargement: true }).png({ palette: true, quality: 85, effort: 7, dither: 0.5 }).toBuffer();
  return `data:image/png;base64,${png.toString('base64')}`;
};

/** Everything of the movie that does not depend on the layout: its parts, its words and what the timeline is worked out from. */
export async function moviePlan(source: MovieSource, scale = 1) {
  const views = await fileViews(source.outputs, shrinkWith(scale));
  const facts = readFacts(source, views.pageHtml, views.texts);
  const script = writeScript(facts);
  const parts: PageParts = {
    title: script.title, description: script.description, aria: script.aria, avatar: script.avatar, topic: script.topic,
    convo: conversation(script, facts, source.welcomeCard, source.resultCard, views.shown), qcard: questionCard(script),
    steps: stepsList(facts.tasks), outfiles: outputFiles(views.shown), skchip: facts.skill.length > 20 ? `${facts.skill.slice(0, 17)}...` : facts.skill,
    pops: sourcePops(script.pops), views: views.panes, titlecard: '', endcard: endCard(script, facts), sources: views.sources, defs: views.defs,
  };
  const m2 = [script.m2.intro, ...script.m2.bullets].join(' ');
  const input: TimelineInput = {
    prompt: facts.prompt, titleChars: facts.title.length + script.titleCard.sub.length, acts: script.acts.map((a) => a.length),
    m2Chars: m2.length, m4Chars: script.m4.length, mcChars: String(script.closing[0]).length + 160 + String(script.closing[2]).length,
    wcHeight: 600, rcHeight: 1150, files: views.shown.length, views: views.timeline, pops: script.pops.length, captions: script.captions, status: script.status,
  };
  return { parts, input, script, facts, shown: views.shown };
}

/** The page with its timeline and the title card that says how long it runs. */
function page(plan: Awaited<ReturnType<typeof moviePlan>>, tl: Timeline): string {
  return moviePage({ ...plan.parts, titlecard: titleCard(plan.script, tl.dur) }, tl);
}

async function launch(): Promise<Browser> {
  const executablePath = chromiumPath();
  if (!executablePath) throw new Error('No Chromium is installed on this Studio to lay out the movie.');
  const { chromium } = await import('playwright-core');
  return chromium.launch({
    executablePath, headless: true, chromiumSandbox: process.env.STUDIO_CHROMIUM_SANDBOX === '1',
    args: ['--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--force-color-profile=srgb', '--disable-lcd-text'],
  });
}

/** Opens a movie page and waits until its engine has laid it out and its embedded pages have loaded. */
async function open(page: Page, html: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setContent(html, { waitUntil: 'load', timeout: 60_000 });
  await page.waitForFunction("document.body.classList.contains('ready') && !!window.__ifr && window.__ifr()", null, { timeout: 60_000 });
  return errors;
}

/**
 * The natural heights of the welcome and result cards in the conversation, as the engine lays them out. (Scripts run in the page
 * are passed as text, so that no helper a bundler adds to compiled functions is missing there.)
 */
async function measureCards(page: Page): Promise<{ wc: number; rc: number }> {
  return page.evaluate(`(() => {
    document.getElementById('task').style.display = 'block';
    const nat = (id) => { const el = document.getElementById('b-' + id); el.style.display = 'block'; el.style.height = 'auto'; return el.offsetHeight; };
    return { wc: nat('wc'), rc: nat('rc') };
  })()`) as Promise<{ wc: number; rc: number }>;
}

/** Draws every second of the movie and returns what went wrong (script errors, and the engine's own checks). */
async function playThrough(page: Page, dur: number, errors: string[]): Promise<string[]> {
  const qa = await page.evaluate(`(() => {
    for (let t = 0; t <= ${dur}; t += 1) window.__seek(t);
    window.__seek(${dur});
    return window.__qa().warnings;
  })()`) as string[];
  return [...errors, ...qa.filter((x) => /not found|does not exist/.test(x))];
}

/**
 * The poster: the workbook (else the first file) just opened, without captions, with the "Watch" label and the movie's length, as
 * the library's posters show it. It is drawn on the full stage and made smaller, as theirs are.
 */
async function poster(page: Page, tl: Timeline): Promise<Buffer> {
  await page.setViewportSize(STAGE);
  const first = tl.views[0];
  const at = first ? first.a + 0.8 : tl.endA + 1;
  const pill = '<span style="width:57px;height:57px;border-radius:50%;background:#fff;display:block;margin-right:18px;flex:none">'
    + '<svg width="57" height="57" viewBox="0 0 57 57" style="display:block"><path d="M19.5 11.5V45.5L45.5 28.5Z" fill="#0F6CBD"/></svg></span>'
    + '<span style="font-size:37px;font-weight:600;letter-spacing:.75px;position:relative;top:-3px">Watch</span>'
    + '<span style="width:3px;height:36px;background:rgba(255,255,255,.8);margin:0 22px 0 19px"></span>'
    + `<span style="font-size:32px;font-weight:400;position:relative;top:-2px">${movieClock(tl.dur)}</span>`;
  const style = 'position:fixed;left:94px;top:975px;height:79px;display:flex;align-items:center;padding:0 28.5px 0 11.5px;border-radius:39.5px;'
    + 'box-sizing:border-box;background:rgba(27,34,48,.95);box-shadow:0 0 0 1.5px rgba(255,255,255,.6),0 9px 27px rgba(0,0,0,.2);color:#fff;z-index:200;'
    + 'font-family:"Segoe UI","Segoe UI Web (West European)",-apple-system,BlinkMacSystemFont,Roboto,"Helvetica Neue",Arial,sans-serif';
  await page.evaluate(`(() => {
    document.body.classList.add('still', 'clean');
    window.dispatchEvent(new Event('resize'));
    window.__seek(${at});
    const pill = document.createElement('div');
    pill.setAttribute('style', ${JSON.stringify(style)});
    pill.innerHTML = ${JSON.stringify(pill)};
    document.body.appendChild(pill);
  })()`);
  await page.waitForTimeout(150);
  const shot = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, ...STAGE } });
  const sharp = (await import('sharp')).default;
  // The library's posters are PNGs of 256 colours, without dithering.
  return sharp(shot).resize(POSTER.width, POSTER.height).png({ palette: true, colours: 256, dither: 0 }).toBuffer();
}

/**
 * Makes a promoted skill's movie: its page in the library's player (self-contained, at most 1.5 MB), its poster (PNG, 1280 by 720)
 * and its length. Throws when no Chromium is installed, or when the movie does not play from start to end without an error.
 */
export async function buildMovie(source: MovieSource): Promise<Movie> {
  const browser = await launch();
  try {
    const tab = await browser.newPage({ viewport: STAGE, deviceScaleFactor: 1 });
    let html = '';
    let tl: Timeline | undefined;
    // Pictures are made smaller, then left out, if the page would be larger than the library takes.
    for (const scale of [1, 0.7, 0.5, 0]) {
      const plan = await moviePlan(source, scale || 0.25);
      if (scale === 0) {
        plan.parts.views = plan.parts.views.replace(/<image [^>]*href="data:[^"]*"\/>/g, '');
        plan.parts.defs = plan.parts.defs.replace(/<image [^>]*href="data:[^"]*"\/>/g, '');
      }
      await open(tab, page(plan, buildTimeline(plan.input)));
      const m = await measureCards(tab);
      tl = buildTimeline({ ...plan.input, wcHeight: m.wc, rcHeight: m.rc });
      html = page(plan, tl);
      if (Buffer.byteLength(html, 'utf8') <= MAX_MOVIE_BYTES) break;
    }
    if (!tl || Buffer.byteLength(html, 'utf8') > MAX_MOVIE_BYTES) throw new Error('The movie is larger than the library takes, even without its pictures.');
    const shown = await browser.newPage({ viewport: STAGE, deviceScaleFactor: 1 });
    const errors = await playThrough(shown, tl.dur, await open(shown, html));
    if (errors.length) throw new Error(`The movie does not play cleanly: ${errors[0]}`.slice(0, 400));
    const png = await poster(shown, tl);
    return { html, poster: png, seconds: tl.dur, length: movieClock(tl.dur) };
  } finally {
    await browser.close().catch(() => undefined);
  }
}
