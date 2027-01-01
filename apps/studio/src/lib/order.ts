import type { Tree, WorkshopRef } from './model';

/**
 * `list` with the items named in `ids` put in that order, in the places those items already hold, so every other item stays
 * where it is. The tree keeps the processes of all organisations in one list and the workshops of all processes in another, so
 * putting one organisation's processes in order must leave everyone else's exactly where they were. Ids not in `list` are ignored.
 */
export function inOrder<T extends { id: string }>(list: readonly T[], ids: readonly string[]): T[] {
  const wanted = new Set(ids);
  const moving = new Map(list.filter((item) => wanted.has(item.id)).map((item) => [item.id, item]));
  const order = [...wanted].filter((id) => moving.has(id)).map((id) => moving.get(id)!);
  let next = 0;
  return list.map((item) => (moving.has(item.id) ? order[next++] : item));
}

/** A process's workshops as the home page lists them: in the person's own order once they have given one, otherwise the latest change first. */
export function workshopsOf(tree: Pick<Tree, 'processes' | 'workshops'>, processId: string | undefined): WorkshopRef[] {
  const own = tree.workshops.filter((w) => w.processId === processId);
  return tree.processes.find((p) => p.id === processId)?.workshopsOrdered ? own : own.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
