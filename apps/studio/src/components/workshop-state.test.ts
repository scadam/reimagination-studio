// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { blankCase, setFigure } from '@/lib/case';
import * as client from './api';
import { useWorkshopState } from './workshop-state';

vi.mock('./i18n', () => ({ useT: () => ({ t: (key: string) => key }) }));

it('keeps quick case edits in order and returns to the last saved figures if a write fails', async () => {
  const base = blankCase();
  const first = Promise.withResolvers<unknown>();
  const second = Promise.withResolvers<unknown>();
  const api = vi.spyOn(client, 'api').mockResolvedValueOnce({ workshop: { case: base }, jobs: [] })
    .mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const notify = vi.fn();
  let state: ReturnType<typeof useWorkshopState>;
  function Workshop() {
    state = useWorkshopState('test', notify);
    return null;
  }
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const root = createRoot(document.createElement('div'));
  try {
    await act(async () => root.render(createElement(Workshop)));
    const team = setFigure(base, 'work.people', { value: 6, basis: 'input' });
    await act(async () => state.saveCase(team));
    await act(async () => state.saveCase(setFigure(state.caseDraft!, 'riskAdjustment', { value: 20, basis: 'input' })));
    expect(api).toHaveBeenCalledTimes(2); // Initial read and first write only.
    await act(async () => first.resolve({ workshop: { case: team } }));
    expect(state!.caseDraft?.riskAdjustment.value).toBe(20);
    expect(api.mock.calls[2][1]?.json).toMatchObject({ case: { work: { people: { value: 6 } }, riskAdjustment: { value: 20 } } });
    await act(async () => second.reject(new Error('Write failed')));
    expect(notify).toHaveBeenCalledWith('Write failed', 'error');
    expect(state!.caseDraft).toBeNull();
    expect(state!.workshop?.case).toEqual(team);
  } finally {
    await act(async () => root.unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
