import { createStore } from './create';
import { uid, buzz } from '../lib/fmt';

export type Route = { key: string; name: string; params?: any; leaving?: boolean };
export type Mode = 'main' | 'demo';
export type SortKey = 'default' | 'gainers' | 'losers' | 'az' | 'price';
type NavState = { mode: Mode; tabs: Record<Mode, string>; stack: Route[]; sheets: Route[]; fx: null | Mode; cat: string; sort: SortKey; dcat: string };

const store = createStore<NavState>(null, { mode: 'main', tabs: { main: 'home', demo: 'dhome' }, stack: [], sheets: [], fx: null, cat: 'all', sort: 'default', dcat: 'all' });
export const useNav = () => store.use();

const OUT = 300;
const wait = (ms: number, f: () => void) => window.setTimeout(f, ms);

export const nav = {
  get: store.get,
  tab(name: string) {
    const s = store.get();
    buzz(6);
    store.set({ tabs: { ...s.tabs, [s.mode]: name }, stack: [], sheets: [] });
  },
  push(name: string, params?: any) {
    const s = store.get();
    const top = s.stack.at(-1);
    if (top && top.name === name && JSON.stringify(top.params) === JSON.stringify(params) && !top.leaving) return;
    buzz(6);
    store.set({ stack: [...s.stack, { key: uid(), name, params }] });
  },
  pop() {
    const s = store.get();
    const live = s.stack.filter(r => !r.leaving);
    const top = live.at(-1);
    if (!top) return;
    store.set({ stack: s.stack.map(r => r.key === top.key ? { ...r, leaving: true } : r) });
    wait(OUT, () => store.set(x => ({ stack: x.stack.filter(r => r.key !== top.key) })));
  },
  /** replace the top page (e.g. trade -> success) */
  replace(name: string, params?: any) {
    const s = store.get();
    const live = s.stack.filter(r => !r.leaving);
    const top = live.at(-1);
    store.set({ stack: [...s.stack.filter(r => r.key !== top?.key), { key: uid(), name, params }] });
  },
  popToRoot() {
    store.set(s => ({ stack: s.stack.map(r => ({ ...r, leaving: true })) }));
    wait(OUT, () => store.set({ stack: [] }));
  },
  sheet(name: string, params?: any) {
    buzz(8);
    store.set(s => ({ sheets: [...s.sheets, { key: uid(), name, params }] }));
  },
  closeSheet(key?: string) {
    const s = store.get();
    const live = s.sheets.filter(r => !r.leaving);
    const target = key ? live.find(r => r.key === key) : live.at(-1);
    if (!target) return;
    store.set({ sheets: s.sheets.map(r => r.key === target.key ? { ...r, leaving: true } : r) });
    wait(OUT, () => store.set(x => ({ sheets: x.sheets.filter(r => r.key !== target.key) })));
  },
  closeAllSheets() {
    store.set(s => ({ sheets: s.sheets.map(r => ({ ...r, leaving: true })) }));
    wait(OUT, () => store.set({ sheets: [] }));
  },
  back() {
    const s = store.get();
    if (s.sheets.some(r => !r.leaving)) return nav.closeSheet();
    if (s.stack.some(r => !r.leaving)) return nav.pop();
  },
  switchMode(mode: Mode) {
    if (store.get().fx) return;
    store.set({ fx: mode });
    wait(520, () => store.set({ mode, stack: [], sheets: [] }));
    wait(1250, () => store.set({ fx: null }));
  },
  /** jump to a main-mode destination from anywhere */
  goMarkets(cat = 'all') { store.set(s => ({ cat, tabs: { ...s.tabs, main: 'markets' }, stack: [], sheets: [] })); },
  setCat(cat: string) { store.set({ cat }); },
  setDemoCat(dcat: string) { store.set({ dcat }); },
  setSort(sort: SortKey) { store.set({ sort }); },
};
