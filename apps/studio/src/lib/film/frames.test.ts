import { describe, expect, it } from 'vitest';
import { pipeFrames } from './frames';

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

describe('drawing an MP4\'s frames for the encoder', () => {
  it('captures the next frame while the one before is written, and writes every frame in order', async () => {
    const events: string[] = [];
    await pipeFrames(3, async (i) => { events.push(`capture ${i}`); await tick(); return Buffer.from([i]); },
      async (frame) => { events.push(`write ${frame[0]}`); await tick(); events.push(`written ${frame[0]}`); });
    expect(events).toEqual(['capture 0', 'write 0', 'capture 1', 'written 0', 'write 1', 'capture 2', 'written 1', 'write 2', 'written 2']);
  });

  it('stops at a write that fails, once the capture under way is done, and says why', async () => {
    let captured = 0;
    const writes: number[] = [];
    await expect(pipeFrames(10, async (i) => { captured++; await tick(); return Buffer.from([i]); },
      async (frame) => { writes.push(frame[0]); await tick(); throw new Error('The movie could not be encoded: broken pipe'); })).rejects.toThrow('broken pipe');
    expect([captured, writes]).toEqual([2, [0]]);
  });

  it('stops at a capture that fails, after the write under way has settled', async () => {
    let settled = false;
    await expect(pipeFrames(10, async (i) => { await tick(); if (i === 1) throw new Error('Drawing the movie took too long and was stopped.'); return Buffer.from([i]); },
      async () => { await tick(); await tick(); settled = true; })).rejects.toThrow('took too long');
    expect(settled).toBe(true);
  });
});
