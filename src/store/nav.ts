import { createStore } from './create';
import { uid, buzz } from '../lib/fmt';
import { auth } from './auth';
import { prefetchCandles } from '../engine/market';
import { ENABLE_EMAIL_FLOWS } from '../lib/features';

export type Route = { key: string; name: string; params?: any; leaving?: boolean };
export type Mode = 'main' | 'demo';
export type SortKey = 'default' | 'gainers' | 'losers' | 'az' | 'price';
type NavState = { mode: Mode; tabs: Record<Mode, string>; stack: Route[]; sheets: Route[]; fx: null | Mode; cat: string; sort: SortKey; dcat: string };

const store = createStore<NavState>(null, { mode: 'main', tabs: { main: 'home', demo: 'dhome' }, stack: [], sheets: [], fx: null, cat: 'all', sort: 'default', dcat: 'all' });
export const useNav = () => store.use();

/**
 * Guests can see the Home screen and charts, nothing else. Every route, sheet and
 * tab goes through these lists, so a locked feature opens the sign-in prompt
 * instead of its screen, wherever the button is.
 */
const GUEST_TABS = new Set(['home']);
const GUEST_PAGES = new Set(['asset', 'chart', 'auth']);
const GUEST_SHEETS = new Set(['installapp', 'notifyme', 'authgate', 'verify', 'forgot', 'indicators', 'chartset', 'tip', 'riskNotice']);
const FEATURE: Record<string, string> = {
  markets: 'Markets', wallet: 'your Wallet', profile: 'your Profile', analyse: 'AI Analyse', trade: 'trade plans', plans: 'plans and subscriptions',
  news: 'market news', calendar: 'the economic calendar', learn: 'Learn', lesson: 'lessons', tools: 'trading tools', risk: 'the risk calculator', heatmap: 'the heatmap', alerts: 'price alerts', compare: 'market compare',
  notifications: 'notifications', search: 'search', alert: 'price alerts', converter: 'the converter', holding: 'your holdings', editProfile: 'your profile', theme: 'themes', dpicker: 'demo trading', dorder: 'demo trading', demo: 'the Demo Arena',
};
const label = (name: string) => FEATURE[name] ?? 'this feature';
const guest = () => !auth.isSignedIn();

const OUT = 300;
const wait = (ms: number, f: () => void) => window.setTimeout(f, ms);

export const nav = {
  get: store.get,
  /** Returns true when signed in; otherwise opens the sign-in prompt and returns false. */
  requireAuth(feature: string) {
    if (!guest()) return true;
    nav.sheet('authgate', { feature });
    return false;
  },
  tab(name: string) {
    const s = store.get();
    if (guest() && !GUEST_TABS.has(name)) { nav.sheet('authgate', { feature: label(name) }); return; }
    buzz(6);
    store.set({ tabs: { ...s.tabs, [s.mode]: name }, stack: [], sheets: [] });
  },
  push(name: string, params?: any) {
    if (guest() && !GUEST_PAGES.has(name)) { nav.sheet('authgate', { feature: label(name) }); return; }
    if ((name === 'asset' || name === 'chart') && params?.sym) prefetchCandles(params.sym);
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
    // Keep future email verification/recovery sheets registered, but inaccessible while email flows are disabled.
    if (!ENABLE_EMAIL_FLOWS && (name === 'verify' || name === 'forgot')) return;
    if (guest() && !GUEST_SHEETS.has(name)) { const feature = label(name); name = 'authgate'; params = { feature }; }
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
    if (mode === 'demo' && guest()) { nav.sheet('authgate', { feature: label('demo') }); return; }
    store.set({ fx: mode });
    wait(520, () => store.set({ mode, stack: [], sheets: [] }));
    wait(1250, () => store.set({ fx: null }));
  },
  /** jump to a main-mode destination from anywhere */
  goMarkets(cat = 'all') { if (guest()) { nav.sheet('authgate', { feature: label('markets') }); return; } store.set(s => ({ cat, tabs: { ...s.tabs, main: 'markets' }, stack: [], sheets: [] })); },
  setCat(cat: string) { store.set({ cat }); },
  setDemoCat(dcat: string) { store.set({ dcat }); },
  setSort(sort: SortKey) { store.set({ sort }); },
};
