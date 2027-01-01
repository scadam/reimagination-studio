import { track } from '@/lib/analytics';
import { createCustomer, createProcess, createWorkshop, editItem, moveProcess, moveWorkshop, NotFound, parseTpid, readTree, remove, rename, reorder } from '@/lib/data';
import { duplicateWorkshop } from '@/lib/duplicate';
import { addEvidence } from '@/lib/evidence';
import { api, BadRequest, body } from '@/lib/http';
import { isAccountProcess } from '@/lib/position/customer';
import { ensureSample, seedSample } from '@/lib/sample';
import { discoveryCatalog } from '@/lib/scenario-library/catalog';
import { skillEvidence, skillFileName } from '@/lib/scenario-library/views';

export const dynamic = 'force-dynamic';

/**
 * GET /api/tree: the workspace's organisations, processes and workshops, first bringing its stored names up to date and adding the current
 * sample organisation when the workspace lacks it. Any signed-in, admitted person (api()), in the workspace they work in.
 */
export const GET = api(async (user) => {
  await ensureSample(user).catch((error) => console.error('[sample]', (error as Error).message));
  return { tree: await readTree(user) };
});

type Action =
  /** tpid: the account's number, typed as the person likes ("1234567"); optional. */
  | { action: 'create'; kind: 'customer'; name: string; tpid?: number | string }
  /** businessUnit: the part of the business it is in (a subsidiary, a franchise or a business unit); optional. */
  | { action: 'create'; kind: 'process'; parentId: string; name: string; businessUnit?: string }
  | { action: 'create'; kind: 'workshop'; parentId: string; name: string; reference?: string }
  | { action: 'rename'; kind: 'customer' | 'process' | 'workshop'; id: string; name: string }
  /** An organisation's name and account number, or a process's name and part of the business; a blank number or part of the business clears it. */
  | { action: 'edit'; kind: 'customer' | 'process'; id: string; name?: string; tpid?: number | string | null; businessUnit?: string | null }
  | { action: 'delete'; kind: 'customer' | 'process' | 'workshop'; id: string }
  | { action: 'duplicate'; kind: 'workshop'; id: string; name: string }
  /** The organisations, the processes of an organisation or the workshops of a process (`parentId`) in a new order: `ids` names each of them once. */
  | { action: 'reorder'; kind: 'customer' | 'process' | 'workshop'; parentId?: string; ids: string[] }
  /** A workshop, with everything in it, under another process (`parentId`), of the same organisation or another. */
  | { action: 'move'; kind: 'workshop'; id: string; parentId: string }
  /** A team, process or function, with all its workshops, under another organisation (`parentId`). */
  | { action: 'move'; kind: 'process'; id: string; parentId: string }
  | { action: 'reset-sample' };

/**
 * POST /api/tree: one change to the tree (see Action): create, rename, edit, delete, duplicate, reorder or move, or reset the sample.
 * Deleting an organisation or a process deletes every workshop under it, with its data. Any signed-in, admitted person (api()), in the
 * workspace they work in.
 */
export const POST = api(async (user, request) => {
  const a = await body<Action>(request);
  if (a.action === 'create') {
    track(user, `${a.kind}.create`, { d: a.name });
    if (a.kind === 'customer') return { created: await createCustomer(user, a.name, false, { tpid: await parseTpid(a.tpid) }) };
    if (a.kind === 'process') return { created: await createProcess(user, a.parentId, a.name, { businessUnit: typeof a.businessUnit === 'string' ? a.businessUnit : undefined }) };
    if (a.kind === 'workshop') {
      if (a.reference !== undefined) {
        const skill = (await discoveryCatalog()).bySkill.get(a.reference);
        if (!skill) throw new NotFound('Scenario not found.');
        const tree = await readTree(user);
        const process = tree.processes.find((p) => p.id === a.parentId && !isAccountProcess(p.name));
        if (!process || !tree.customers.some((c) => c.id === process.customerId && !c.sample)) throw new BadRequest('Choose a process.');
        const w = await createWorkshop(user, process.id, a.name, { engagement: { persona: skill.persona, stage: 'pre_workshop' } });
        const reference = skillEvidence(skill, { customer_name: w.context.customer, business_unit: process.businessUnit }, null);
        try {
          await addEvidence(user, w.id, skillFileName(skill), Buffer.from(reference), '', { kind: 'document' });
        } catch (e) {
          console.error('[discover] reference upload failed', w.id, (e as Error).message);
          return { created: { id: w.id }, referenceFailed: true };
        }
        track(user, 'evidence.upload', { w: w.id, k: 1, d: 'md' });
        return { created: { id: w.id } };
      }
      const w = await createWorkshop(user, a.parentId, a.name);
      return { created: { id: w.id } };
    }
  }
  if (a.action === 'rename') { await rename(user, a.kind, a.id, a.name); return { ok: true }; }
  if (a.action === 'edit') {
    if ((a.kind !== 'customer' && a.kind !== 'process') || typeof a.id !== 'string') throw new BadRequest('Invalid request body.');
    await editItem(user, a.kind, a.id, a.kind === 'customer'
      ? { ...(typeof a.name === 'string' ? { name: a.name } : {}), ...('tpid' in a ? { tpid: (await parseTpid(a.tpid)) ?? null } : {}) }
      : { ...(typeof a.name === 'string' ? { name: a.name } : {}), ...('businessUnit' in a ? { businessUnit: typeof a.businessUnit === 'string' ? a.businessUnit : null } : {}) });
    track(user, `${a.kind}.edit`);
    return { ok: true };
  }
  if (a.action === 'delete') { track(user, `${a.kind}.delete`); return remove(user, a.kind, a.id); }
  if (a.action === 'duplicate') { track(user, 'workshop.duplicate'); return { created: await duplicateWorkshop(user, String(a.id), String(a.name ?? '')) }; }
  if (a.action === 'reorder') { await reorder(user, a.kind, a.parentId, a.ids); track(user, 'tree.reorder', { d: a.kind }); return { ok: true }; }
  if (a.action === 'move') {
    if (a.kind === 'process' && typeof a.id === 'string' && typeof a.parentId === 'string') {
      const moved = await moveProcess(user, a.id, a.parentId);
      track(user, 'process.move');
      return { ok: true, moved };
    }
    if (a.kind !== 'workshop' || typeof a.id !== 'string' || typeof a.parentId !== 'string') throw new BadRequest('Choose the workshop and the process to move it to.');
    const moved = await moveWorkshop(user, a.id, a.parentId);
    track(user, 'workshop.move', { w: a.id });
    return { ok: true, moved };
  }
  if (a.action === 'reset-sample') { track(user, 'sample.reset'); await seedSample(user); return { ok: true }; }
  throw new BadRequest('Unknown action.');
});
