/**
 * A limit on how many of one kind of work run at once in this process: up to `size` at a time, the rest waiting in the order they
 * came. `onWait` is called when a piece of work has to wait, so a run can say so.
 */
export function slots(size: number) {
  let active = 0;
  const waiting: Array<() => void> = [];
  const release = () => {
    active--;
    const next = waiting.shift();
    if (next) { active++; next(); }
  };
  return async <T>(work: () => Promise<T>, onWait?: () => void): Promise<T> => {
    if (active < size && !waiting.length) active++;
    else {
      onWait?.();
      await new Promise<void>((resolve) => { waiting.push(resolve); });
    }
    try { return await work(); } finally { release(); }
  };
}
