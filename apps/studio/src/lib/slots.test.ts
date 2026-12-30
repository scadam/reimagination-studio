import { describe, expect, it } from 'vitest';
import { slots } from './slots';

describe('slots', () => {
  it('run at most their size at once, the others in the order they came, and free a slot when work fails', async () => {
    const turn = slots(2);
    let active = 0;
    let most = 0;
    const started: number[] = [];
    const waited: number[] = [];
    const work = (i: number, fail = false) => turn(async () => {
      active++;
      most = Math.max(most, active);
      started.push(i);
      await new Promise((resolve) => setTimeout(resolve, 10));
      active--;
      if (fail) throw new Error('failed');
      return i;
    }, () => waited.push(i));
    const results = await Promise.allSettled([work(1), work(2, true), work(3), work(4), work(5)]);
    expect(most).toBe(2);
    expect(started).toEqual([1, 2, 3, 4, 5]);
    expect(waited).toEqual([3, 4, 5]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled', 'fulfilled', 'fulfilled']);
  });
});
