import { useSyncExternalStore } from 'react';

export function createStore<T extends object>(key: string | null, initial: T) {
  let state: T = initial;
  if (key) {
    try {
      const raw = localStorage.getItem('berrex2:' + key);
      if (raw) state = { ...initial, ...JSON.parse(raw) };
    } catch { /* corrupted storage -> defaults */ }
  }
  const subs = new Set<() => void>();
  let saveTimer: number | undefined;
  const persist = () => {
    if (!key) return;
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      try { localStorage.setItem('berrex2:' + key, JSON.stringify(state)); } catch { /* quota */ }
    }, 120);
  };
  const subscribe = (l: () => void) => { subs.add(l); return () => { subs.delete(l); }; };
  const get = () => state;
  const set = (p: Partial<T> | ((s: T) => Partial<T>)) => {
    const patch = typeof p === 'function' ? p(state) : p;
    state = { ...state, ...patch };
    persist();
    subs.forEach(l => l());
  };
  const use = () => useSyncExternalStore(subscribe, get);
  return { get, set, subscribe, use };
}
