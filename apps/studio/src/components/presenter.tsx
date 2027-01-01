'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const KEY = 'studio.presenting';
type Ctx = { presenting: boolean; setPresenting: (on: boolean) => void };
const Presenter = createContext<Ctx>({ presenting: false, setPresenting: () => undefined });

/**
 * Hide names (presenter mode): organisation names are hidden so a person can share the whole window with an organisation. The choice stays in
 * this browser until it is turned off, every open Studio tab follows it, and Alt+Shift+H turns it on and off from anywhere. Names only
 * arrive with the data, after the page has read the choice, so they never show first.
 */
export function PresenterProvider({ children }: { children: ReactNode }) {
  const [presenting, set] = useState(false);
  useEffect(() => { set(localStorage.getItem(KEY) === '1'); }, []);
  const setPresenting = useCallback((on: boolean) => { set(on); localStorage.setItem(KEY, on ? '1' : '0'); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.code === 'KeyH') { e.preventDefault(); setPresenting(!presenting); }
    };
    const sync = (e: StorageEvent) => { if (e.key === KEY) set(e.newValue === '1'); };
    window.addEventListener('keydown', key);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('storage', sync); };
  }, [presenting, setPresenting]);
  const value = useMemo(() => ({ presenting, setPresenting }), [presenting, setPresenting]);
  return <Presenter.Provider value={value}>{children}</Presenter.Provider>;
}

/** Whether names are hidden, and the switch. */
export const usePresenter = () => useContext(Presenter);
