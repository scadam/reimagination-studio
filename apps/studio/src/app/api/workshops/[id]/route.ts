import { track } from '@/lib/analytics';
import { applyBrief, applyConfirmToday } from '@/lib/brief';
import { CaseSchema } from '@/lib/case/schema';
import { getWorkshop, updateWorkshop } from '@/lib/data';
import { publicOrigin } from '@/lib/env';
import { loadSkills } from '@/lib/export/plugin';
import { checkWebSelection } from '@/lib/export/scenario';
import { api, BadRequest, body, type Params } from '@/lib/http';
import { publicJob, workshopJobs } from '@/lib/jobs';
import { rehearsalBasis } from '@/lib/kit/basis';
import { demoUrl } from '@/lib/mcp/servers';
import { EVIDENCE_PURPOSES, pluginSkill, type Case, type Diagram, type Workshop } from '@/lib/model';
import { removePlanned } from '@/lib/planned';
import { answerQuestion, questionsOf } from '@/lib/questions';
import { listForWorkshop, workshopFile } from '@/lib/studio-mcp/artifacts';
import { voiceAvailable } from '@/lib/voice';

export const dynamic = 'force-dynamic';

/**
 * The workshop as the page gets it: with its open questions, and each server with its current address instead of its token field (a demo
 * server's address is built from its token, so whoever holds the address can call that server).
 */
export function present(w: Workshop) {
  return { ...w, questions: questionsOf(w), servers: w.servers.map((s) => ({ ...s, url: s.kind === 'demo' && s.token ? demoUrl(s.token, publicOrigin()) : s.url, token: undefined })) };
}

/**
 * GET /api/workshops/<id>: the workshop (see present), its background runs, its files and whether narration is available. Any signed-in,
 * admitted person (api()), in the workspace they work in.
 */
export const GET = api<Params<{ id: string }>>(async (user, _request, { params }) => {
  const { id } = await params;
  const workshop = await getWorkshop(user, id);
  const [jobs, files] = await Promise.all([workshopJobs(user, id), listForWorkshop(user, id)]);
  return { workshop: present(workshop), jobs: jobs.map(publicJob), files: files.map(workshopFile), voice: voiceAvailable() };
});

const validDiagram = (d: unknown): d is Diagram => {
  const x = d as Diagram;
  return Boolean(x && Array.isArray(x.lanes) && Array.isArray(x.nodes) && Array.isArray(x.edges) && x.nodes.length <= 300 && x.edges.length <= 600);
};

/**
 * Direct edits from the UI: notes, answers to open questions, diagrams (positions, labels, connections), case drivers, removing a skill the
 * person described, the goal of the session (brief, with signOff: true to confirm it), and confirmation of today's process or a rehearsal.
 */
export const PATCH = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  const input = await body<{ notes?: string; asIs?: Diagram; toBe?: Diagram; case?: Case; evidenceNote?: { id: string; note?: string; purpose?: unknown }; answer?: { id: string; text: string }; removePlanned?: string; brief?: unknown; confirmToday?: unknown; rehearsal?: { basis: string; shown?: boolean }; customerBrand?: boolean }>(request);
  const proof = input.rehearsal;
  if (proof !== undefined) {
    if (!proof || typeof proof.basis !== 'string' || !proof.basis || (proof.shown !== undefined && typeof proof.shown !== 'boolean') || Object.keys(input).length !== 1) throw new BadRequest('Invalid request body.');
    const at = new Date().toISOString();
    const recorded = await updateWorkshop(user, id, async (w) => {
      if (proof.basis !== rehearsalBasis(w)) throw new BadRequest('The workshop has changed since this demo was designed.');
      const ids = w.skills.filter(pluginSkill).map((s) => s.id);
      const check = await checkWebSelection(w, await loadSkills(user, w, ids));
      if (!check.passed) throw new BadRequest(check.errors.join(' '));
      if (proof.shown === true) {
        if (w.sample || w.rehearsal?.basis !== proof.basis) throw new BadRequest('Invalid request body.');
        if (w.rehearsal.shownAt) return false;
        w.rehearsal.shownAt = at;
      } else {
        if (w.rehearsal?.basis === proof.basis) return false;
        w.rehearsal = { basis: proof.basis, at };
      }
      return true;
    });
    if (recorded) track(user, proof.shown ? 'demo.shown' : 'demo.rehearsed', { w: id });
    return { workshop: present(await getWorkshop(user, id)) };
  }
  // What shows a person worked on the case, for the usage view.
  if (input.case !== undefined) track(user, 'case.edit', { w: id });
  if (input.answer && typeof input.answer.id === 'string') track(user, 'question.answer', { w: id });
  if (typeof input.removePlanned === 'string') {
    await removePlanned(user, id, input.removePlanned);
    return { workshop: present(await getWorkshop(user, id)) };
  }
  await updateWorkshop(user, id, (w) => {
    if (typeof input.customerBrand === 'boolean' && input.customerBrand !== w.customerBrand) {
      w.customerBrand = input.customerBrand;
      for (const film of [w.demoKit, ...(w.demoKit?.variants ?? [])]) {
        if (film?.media) { delete film.media.video; delete film.media.visual; }
      }
    }
    if (typeof input.notes === 'string') w.notes = input.notes.slice(0, 20_000);
    if (input.answer && typeof input.answer.id === 'string') answerQuestion(w, input.answer.id, String(input.answer.text ?? ''));
    if (input.asIs !== undefined) { if (!validDiagram(input.asIs)) throw new BadRequest('Invalid diagram.'); w.asIs = input.asIs; }
    if (input.toBe !== undefined) { if (!validDiagram(input.toBe)) throw new BadRequest('Invalid diagram.'); w.toBe = input.toBe; }
    if (input.case !== undefined) {
      const parsed = CaseSchema.safeParse(input.case);
      if (!parsed.success) throw new BadRequest('Invalid case.');
      if (w.case) w.caseHistory = [w.case, ...(w.caseHistory ?? [])].slice(0, 10);
      w.case = parsed.data;
    }
    if (input.evidenceNote) {
      const { id: evidenceId, note, purpose } = input.evidenceNote;
      const e = w.evidence.find((x) => x.id === evidenceId);
      if (!e) throw new BadRequest('File not found.');
      if (note !== undefined) e.note = String(note).slice(0, 500);
      if (purpose === null) delete e.purpose;
      else if (purpose !== undefined) {
        const role = EVIDENCE_PURPOSES.find((v) => v === purpose);
        if (!role) throw new BadRequest('Invalid request body.');
        e.purpose = role;
      }
    }
    if (input.brief !== undefined) applyBrief(w, input.brief);
    if (input.confirmToday === true) applyConfirmToday(w);
  });
  return { workshop: present(await getWorkshop(user, id)) };
});
