/** How long drawing an MP4's frames took, in milliseconds: capturing them in the browser, and then waiting for the encoder to take them. */
export type FrameStats = { capture: number; wait: number };

/**
 * Captures `count` frames and writes each one, in order, to the encoder. The next frame is captured while the one before is being written,
 * so the browser draws while the encoder reads: the frames and their order are the same as one at a time, only sooner. A failure stops it
 * once the write under way has settled.
 */
export async function pipeFrames(count: number, capture: (i: number) => Promise<Buffer>, write: (frame: Buffer) => Promise<void>): Promise<FrameStats> {
  const stats: FrameStats = { capture: 0, wait: 0 };
  let pending: Promise<void> = Promise.resolve();
  try {
    for (let i = 0; i < count; i++) {
      const t0 = Date.now();
      const frame = await capture(i);
      const t1 = Date.now();
      await pending;
      stats.capture += t1 - t0;
      stats.wait += Date.now() - t1;
      pending = write(frame);
      // Handled here as well as when it is awaited, so that a write failing while the next frame is captured is never left unhandled.
      pending.catch(() => undefined);
    }
    const t2 = Date.now();
    await pending;
    stats.wait += Date.now() - t2;
    return stats;
  } catch (error) {
    await pending.catch(() => undefined);
    throw error;
  }
}
