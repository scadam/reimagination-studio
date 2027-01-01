'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Case, Workshop, WorkshopFile } from '@/lib/model';
import type { Stage } from '@/lib/stages';
import { api, ApiError, askToConnect } from './api';
import { useT } from './i18n';

/** One run (an analysis, a skill, a pack…) as the workshop page follows it: what it works on, its state, progress notes and any error. */
export type JobView = { id: string; kind: string; target?: string; status: 'queued' | 'running' | 'done' | 'failed'; notes: string[]; startedAt: string; endedAt?: string; error?: string };

/** A tab of the workshop page (a stage), or a part of one by its earlier tab name: the case and the map (With agent), skills and tools (Build). */
export type WorkshopTab = Stage | 'case' | 'diagram' | 'tools' | 'skills';

type Ctx = {
  workshop: Workshop;
  /** Display text only: never save the presenter's organisation alias back into the workshop. */
  hide: (text: string) => string;
  reload: () => Promise<void>;
  save: (patch: Record<string, unknown>) => Promise<void>;
  caseDraft: Case | null;
  saveCase: (next: Case) => void;
  run: (payload: Record<string, unknown>) => Promise<JobView | null>;
  jobs: JobView[];
  /** The files Cowork made for this workshop through the connector, newest version of each. */
  files: WorkshopFile[];
  /** Whether this Studio speaks the films' narration (an Azure AI Speech voice is set up). */
  voice: boolean;
  busy: (kind: string, target?: string) => JobView | undefined;
  /** Runs in progress for this workshop (they run in parallel, up to MAX_PARALLEL per person). */
  active: number;
  notify: (message: string, tone?: 'info' | 'error') => void;
  /** Switches the workshop to another tab, or to a part of one (case, diagram, tools, skills). */
  openTab?: (tab: WorkshopTab) => void;
};

/** The server runs up to three jobs per person at once (lib/jobs.ts). */
export const MAX_PARALLEL = 3;

/** Carries the open workshop, its runs and its actions to the tabs of the workshop page. */
export const WorkshopContext = createContext<Ctx | null>(null);
/** The open workshop's state and actions, for a tab; fails outside the workshop page. */
export const useWorkshop = () => {
  const ctx = useContext(WorkshopContext);
  if (!ctx) throw new Error('No workshop.');
  return ctx;
};

/**
 * Loads a workshop with its runs, its Cowork files and whether the Studio has a voice, and keeps it current: follows each queued or running
 * job until it settles (retrying network blips), saves changes, and starts runs, no more than MAX_PARALLEL at once; a person not yet
 * connected to GitHub Copilot is asked to connect first.
 */
export function useWorkshopState(id: string, notify: Ctx['notify']) {
  const { t } = useT();
  const [workshop, setWorkshop] = useState<Workshop | null>(null);
  const [jobs, setJobs] = useState<JobView[]>([]);
  const [files, setFiles] = useState<WorkshopFile[]>([]);
  const [voice, setVoice] = useState(false);
  const [error, setError] = useState('');
  const polling = useRef(new Set<string>());

  const reload = useCallback(async () => {
    try {
      const data = await api<{ workshop: Workshop; jobs: JobView[]; files?: WorkshopFile[]; voice?: boolean }>(`/api/workshops/${id}`);
      setWorkshop(data.workshop);
      setFiles(data.files ?? []);
      setVoice(data.voice === true);
      setJobs((current) => {
        const known = new Map(current.map((j) => [j.id, j]));
        for (const j of data.jobs) if (!known.has(j.id)) known.set(j.id, j);
        return [...known.values()];
      });
    } catch (e) { setError((e as Error).message); }
  }, [id]);

  useEffect(() => { void reload(); }, [reload]);

  // Poll every running job until it settles, then refresh the workshop.
  useEffect(() => {
    for (const job of jobs) {
      if ((job.status !== 'running' && job.status !== 'queued') || polling.current.has(job.id)) continue;
      polling.current.add(job.id);
      let misses = 0;
      const tick = async () => {
        try {
          const data = await api<{ job: JobView; result?: { note?: unknown } | null }>(`/api/jobs/${job.id}`);
          misses = 0;
          setJobs((all) => all.map((j) => (j.id === job.id ? data.job : j)));
          if (data.job.status === 'running' || data.job.status === 'queued') { setTimeout(tick, 2000); return; }
          polling.current.delete(job.id);
          if (data.job.status === 'failed') notify(data.job.error ?? t('error.runFailed'), 'error');
          // A change to the case or the film, and a demo pack, say in a sentence what they did, since the page simply shows the result.
          else if (['adjust', 'film-edit', 'produce'].includes(data.job.kind) && typeof data.result?.note === 'string' && data.result.note.trim()) notify(data.result.note.trim().slice(0, 600));
          await reload();
        } catch (e) {
          // A blip (a deploy moving the traffic, the network) is retried; only an unknown run is reported at once.
          if (!(e instanceof ApiError && e.status === 404) && ++misses < 6) { setTimeout(tick, 2000 * misses); return; }
          polling.current.delete(job.id);
          setJobs((all) => all.map((j) => (j.id === job.id ? { ...j, status: 'failed', error: (e as Error).message } : j)));
          notify((e as Error).message, 'error');
        }
      };
      setTimeout(tick, 1500);
    }
  }, [jobs, notify, reload, t]);

  const save = useCallback(async (patch: Record<string, unknown>) => {
    const data = await api<{ workshop: Workshop }>(`/api/workshops/${id}`, { method: 'PATCH', json: patch });
    setWorkshop(data.workshop);
  }, [id]);

  // A PATCH replaces the whole case. Edit the latest draft, not the last reply, and keep saves in Undo order across tab switches.
  const [caseDraft, setCaseDraft] = useState<Case | null>(null);
  const caseWrites = useRef(Promise.resolve());
  const saveCase = useCallback((next: Case) => {
    setCaseDraft(next);
    caseWrites.current = caseWrites.current
      .then(() => save({ case: next }))
      .catch((e: Error) => notify(e.message, 'error'))
      .finally(() => setCaseDraft((draft) => draft === next ? null : draft));
  }, [save, notify]);

  const run = useCallback(async (payload: Record<string, unknown>) => {
    if (jobs.filter((j) => j.status === 'running' || j.status === 'queued').length >= MAX_PARALLEL) {
      notify(t('workshop.runsFull', { max: MAX_PARALLEL }), 'error');
      return null;
    }
    try {
      const data = await api<{ job: JobView }>(`/api/workshops/${id}/run`, { method: 'POST', json: payload });
      setJobs((all) => [...all.filter((j) => j.id !== data.job.id), data.job]);
      // A described skill is added to the plan as the run starts: show its card (with the run's progress) now.
      if (payload.kind === 'forge' && !payload.suggestionId) await reload();
      return data.job;
    } catch (e) {
      // Not connected to GitHub Copilot yet: connect, and the run carries on when the person is back.
      if (e instanceof ApiError && e.reason === 'github') { askToConnect(payload); return null; }
      notify((e as Error).message, 'error');
      return null;
    }
  }, [id, jobs, notify, reload, t]);

  const busy = useCallback((kind: string, target?: string) =>
    jobs.find((j) => j.kind === kind && (target === undefined || j.target === target) && (j.status === 'running' || j.status === 'queued')), [jobs]);
  const active = jobs.filter((j) => j.status === 'running' || j.status === 'queued').length;

  return { workshop, setWorkshop, reload, save, caseDraft, saveCase, run, jobs, files, voice, busy, active, error };
}
