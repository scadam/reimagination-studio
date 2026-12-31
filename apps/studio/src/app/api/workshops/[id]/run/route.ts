import { analyseWorkshop, type AnalysisScope } from '@/lib/analysis';
import { draftBrief, TODAY_FIRST } from '@/lib/brief';
import { adjustCase, updateCaseTerms } from '@/lib/case/adjust';
import { findCash } from '@/lib/case/cash';
import { getWorkshop, readSettings } from '@/lib/data';
import { forgeSkill, refineSkill } from '@/lib/forge';
import { requireGithub } from '@/lib/github';
import { api, BadRequest, body, type Params } from '@/lib/http';
import { tFor } from '@/lib/i18n/catalogs';
import { DEFAULT_LOCALE } from '@/lib/i18n/locales';
import { ensureFilmMedia, filmAvailable, renderFilmVideo, renderVariantVideo } from '@/lib/film/render';
import { assertCanStart, publicJob, startJob } from '@/lib/jobs';
import { changeFilmTheme, customiseFilm } from '@/lib/kit/customise';
import { canAddLanguage, writeFilmLanguage } from '@/lib/kit/language';
import { isTheme } from '@/lib/kit/theme';
import { buildDemoServer } from '@/lib/mcp/build';
import { BRIEF_FILES, BRIEF_LIMIT, planSkill } from '@/lib/planned';
import { claimRun, ensureDesign, prepareDeck, produceDemo, productionNote, runsLeft } from '@/lib/production';
import { hasToday } from '@/lib/stages';
import { startWalkthrough } from '@/lib/walkthrough/write';
import type { User } from '@/lib/identity/session';

export const dynamic = 'force-dynamic';

type Run =
  | { kind: 'analyse'; web?: boolean; scope?: AnalysisScope }
  | { kind: 'brief' }
  | { kind: 'adjust'; instruction: string }
  | { kind: 'update-terms' }
  | { kind: 'find-cash'; outcomeId?: string }
  | { kind: 'work-out'; outcomeId: string }
  | { kind: 'build-server'; needId: string }
  | { kind: 'change-server'; serverId: string; instruction: string }
  | { kind: 'forge'; suggestionId?: string; brief?: string; files?: string[]; target?: 'cowork' | 'app' | 'copilot-studio' | 'autopilot'; approvedAssetIds?: string[] }
  | { kind: 'refine'; skillId: string; instruction: string }
  | { kind: 'deck'; film?: boolean }
  | { kind: 'kit'; redesign?: boolean }
  | { kind: 'film' }
  | { kind: 'film-edit'; instruction: string }
  | { kind: 'produce'; redesign?: boolean }
  | { kind: 'film-theme'; theme: string }
  | { kind: 'film-language'; locale: string }
  | { kind: 'walkthrough' };

/**
 * The movie for the deck, drawn in a run of its own after the design (one movie at a time on the Studio, a few minutes each). A person's own
 * request (`retryVoice`) also tries the narration's voice again where it failed before.
 */
function drawFilm(user: User, id: string, o: { retryVoice?: boolean } = {}) {
  return startJob(user, 'film', id, async (say) => {
    await renderFilmVideo(user, id, (f) => say(`Drawing the movie for the deck (${Math.round(f * 100)}%)`), say, undefined, o);
    return { note: 'The movie for the deck is drawn.' };
  });
}

/** Start long model work in the background; the page polls /api/jobs/<id>. */
export const POST = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  await getWorkshop(user, id);
  const r = await body<Run>(request);
  // Every run uses the person's own GitHub Copilot: without it, the page asks them to connect instead of failing.
  await requireGithub(user);
  const text = (v: unknown, max = 4000) => {
    const s = String(v ?? '').trim();
    if (!s) throw new BadRequest('Say what you want changed.');
    return s.slice(0, max);
  };
  let job;
  switch (r.kind) {
    // Web research is opt-in: it takes 15 minutes or longer, so only an explicit true turns it on. The scope says what the analysis makes:
    // today's process, the new way from it (which needs today), or both (as before the stages, and when none is given).
    case 'analyse': {
      const web = r.web === true;
      const scope: AnalysisScope = r.scope === 'today' || r.scope === 'design' ? r.scope : 'all';
      if (scope === 'design' && !hasToday(await getWorkshop(user, id))) throw new BadRequest(TODAY_FIRST);
      job = startJob(user, 'analyse', id, (say) => analyseWorkshop(user, id, say, { web, scope }));
      break;
    }
    // The goal of the session drafted by the model (the Goal tab's "Draft it for me").
    case 'brief': job = startJob(user, 'brief', id, (say) => draftBrief(user, id, say)); break;
    case 'adjust': { const instruction = text(r.instruction); job = startJob(user, 'adjust', id, (say) => adjustCase(user, id, instruction, say)); break; }
    // Shown and followed like an adjustment, so the Case tab needs nothing new to wait for it.
    case 'update-terms': job = startJob(user, 'adjust', id, (say) => updateCaseTerms(user, id, say)); break;
    // Researches the evidence and the web for the money behind the KPIs (all of them, or one); followed like an adjustment too.
    // "work-out" is what an earlier version of the page sent for one outcome.
    case 'find-cash': case 'work-out': {
      const outcomeId = String(r.outcomeId ?? '').trim().slice(0, 60);
      if (r.kind === 'work-out' && !outcomeId) throw new BadRequest('Choose an outcome.');
      job = startJob(user, 'adjust', id, (say) => findCash(user, id, say, outcomeId ? { outcomeId } : {}));
      break;
    }
    case 'build-server': job = startJob(user, 'server', id, (say) => buildDemoServer(user, id, { needId: r.needId }, say), r.needId); break;
    case 'change-server': { const instruction = text(r.instruction); job = startJob(user, 'server', id, (say) => buildDemoServer(user, id, { serverId: r.serverId, instruction }, say), r.serverId); break; }
    case 'forge': {
      let suggestionId = r.suggestionId;
      // A described skill joins the plan first: it shows as a card with its progress, and analysis fits it in. The files the person
      // attached to it are already in the evidence (uploaded from the Skills tab, or chosen there); the plan names them by id.
      if (!suggestionId) {
        const brief = String(r.brief ?? '').trim();
        if (!brief) throw new BadRequest('Choose a suggested skill or describe the job.');
        assertCanStart(user);
        const files = Array.isArray(r.files) ? r.files.filter((f): f is string => typeof f === 'string').slice(0, BRIEF_FILES) : [];
        suggestionId = (await planSkill(user, id, brief.slice(0, BRIEF_LIMIT), files)).id;
      }
      const sid = suggestionId;
      const target = r.target === 'app' || r.target === 'copilot-studio' || r.target === 'cowork' || r.target === 'autopilot' ? r.target : undefined;
      job = startJob(user, 'forge', id, (say) => forgeSkill(user, id, { suggestionId: sid, target, approvedAssetIds: r.approvedAssetIds }, say), sid);
      break;
    }
    case 'refine': { const instruction = text(r.instruction); job = startJob(user, 'refine', id, (say) => refineSkill(user, id, r.skillId, instruction, say), r.skillId); break; }
    // Everything the deck the page draws is made from: the slide copy, the demo design and the film (the page then downloads the film).
    // The customer pre-read has no film, so it asks for none.
    case 'deck': { const film = r.film !== false; job = startJob(user, 'deck', id, async (say) => {
      const made = await prepareDeck(user, id, { film }, { report: (_percent, step) => say(step), say });
      return { film: made.film?.status ?? 'skipped', ...(made.film?.reason ? { reason: made.film.reason } : {}) };
    }); break; }
    // The demo design (the flow, the prompts, the documents, the film and its narration), with the film's sound and poster so that the
    // Demo tab plays it at once; the MP4 for the deck and the walkthrough of the demo follow in runs of their own.
    case 'kit': {
      const w = await getWorkshop(user, id);
      if (!w.analysedAt) throw new BadRequest('Analyse the evidence first.');
      const redesign = r.redesign === true || !w.demoKit;
      job = startJob(user, 'kit', id, async (say) => {
        await ensureDesign(user, id, { redesign, strict: true }, { say });
        if (filmAvailable().ok) {
          await ensureFilmMedia(user, id, say);
          try { drawFilm(user, id); } catch { /* the person has three runs going: the deck draws the film when it is made */ }
        }
        try { startWalkthrough(user, id); } catch { /* the person has three runs going: Present the walkthrough writes it when asked */ }
        return {};
      });
      break;
    }
    case 'film': {
      const w = await getWorkshop(user, id);
      if (!w.demoKit) throw new BadRequest('Design the demo first.');
      const can = filmAvailable();
      if (!can.ok) throw new BadRequest(can.reason);
      job = drawFilm(user, id, { retryVoice: true });
      break;
    }
    // The film changed in the person's words: its sound and poster are made again so that the tab plays it at once, and the MP4 for the
    // deck follows in a run of its own. A change that leaves the film as it was makes nothing again.
    case 'film-edit': {
      const instruction = text(r.instruction, 600);
      if (!(await getWorkshop(user, id)).demoKit) throw new BadRequest('Design the demo first.');
      job = startJob(user, 'film-edit', id, async (say) => {
        const made = await customiseFilm(user, id, instruction, say);
        if (made.changed && filmAvailable().ok) {
          await ensureFilmMedia(user, id, say);
          try { drawFilm(user, id); } catch { /* the person has three runs going: the deck draws the film when it is made */ }
        }
        return made;
      });
      break;
    }
    // The film in another style (Style on the Demo tab): its music, colours and narrator's pace change at once, as a change Undo brings
    // back; its sound and poster are made again so that the tab plays it, and the MP4 for the deck follows in a run of its own.
    case 'film-theme': {
      const theme = r.theme;
      if (!isTheme(theme)) throw new BadRequest('Choose a style for the movie.');
      if (!(await getWorkshop(user, id)).demoKit) throw new BadRequest('Design the demo first.');
      job = startJob(user, 'film-theme', id, async (say) => {
        const made = await changeFilmTheme(user, id, theme);
        if (made.changed && filmAvailable().ok) {
          await ensureFilmMedia(user, id, say);
          try { drawFilm(user, id); } catch { /* the person has three runs going: the deck draws the film when it is made */ }
        }
        return made;
      });
      break;
    }
    // The film in another language (Add a language on the Demo tab): its words and narration written in that language, then its sound,
    // poster and MP4 with a voice in that language, one film at a time on the Studio. A run of its own for each language.
    case 'film-language': {
      const kit = (await getWorkshop(user, id)).demoKit;
      if (!kit) throw new BadRequest('Design the demo first.');
      const locale = r.locale;
      if (!canAddLanguage(kit, locale)) throw new BadRequest('Choose another language for the movie.');
      job = startJob(user, 'film-language', id, async (say) => {
        await writeFilmLanguage(user, id, locale, say);
        if (filmAvailable().ok) await renderVariantVideo(user, id, locale, (f) => say(`Drawing the movie (${Math.round(f * 100)}%)`), say);
        return {};
      }, locale);
      break;
    }
    // The demo pack, made on the Studio: the design, the deck with the film, the plugin and the demonstration documents (minutes).
    case 'produce': {
      const w = await getWorkshop(user, id);
      if (!w.analysedAt) throw new BadRequest('Analyse the evidence first.');
      if (!w.skills.length) throw new BadRequest('Create the skills first: the plugin carries them.');
      if ((await runsLeft(user)) <= 0) throw new BadRequest('You have made as many demo packs as this Studio allows today. Try again tomorrow.');
      const redesign = r.redesign === true;
      const t = tFor((await readSettings(user)).language ?? DEFAULT_LOCALE);
      job = startJob(user, 'produce', id, async (say) => {
        await claimRun(user);
        const made = await produceDemo(user, id, { redesign }, { report: (_percent, step) => say(step), say });
        return { note: productionNote(made, t) };
      });
      break;
    }
    // The walkthrough of the demo a person presents full screen (Present the walkthrough on the Demo tab), written from the design.
    case 'walkthrough': {
      if (!(await getWorkshop(user, id)).demoKit) throw new BadRequest('Design the demo first.');
      job = startWalkthrough(user, id);
      break;
    }
    default: throw new BadRequest('Unknown run.');
  }
  return { job: publicJob(job) };
});
