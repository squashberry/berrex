import { createStore } from './create';
import { market } from '../engine/market';
import { BY_SYM } from '../engine/instruments';
import { fmtPrice } from '../engine/market';
import { uid } from '../lib/fmt';
import { toast } from './toast';

export type Alert = { id: string; sym: string; cond: 'above' | 'below'; price: number; created: number; firedAt?: number; note?: string };
export type Notif = { id: string; title: string; body: string; ts: number; read: boolean; kind: 'alert' | 'demo' | 'system' | 'market' | 'signal' };
export type Holding = { id: string; sym: string; qty: number; avg: number; created: number };
export type Plan = { id: string; sym: string; side: 'buy' | 'sell'; type: 'market' | 'limit' | 'stop'; size: number; price: number; sl?: number; tp?: number; created: number; note?: string };
export type Profile = { name: string; email: string; avatar: number; joined: number };

export type Settings = {
  onboarded: boolean;
  profile: Profile | null;
  /** Last BerreX Auth UUID used to isolate this browser's local workspace. */
  accountId?: string;
  theme: 'light' | 'dark' | 'auto';
  watch: string[];
  alerts: Alert[];
  notifs: Notif[];
  holdings: Holding[];
  plans: Plan[];
  sample: boolean;
  hideBalance: boolean;
  haptics: boolean;
  tips: boolean;
  lessons: string[];
  brokerUrl: string;
  lastTip: number;
  /** Pro Plus: automatic notifications for high-strength signals. `min` is the lowest strength (%) to notify. */
  autoSignal?: { on: boolean; min: 70 | 80 | 90 };
  installationId?: string;
  pending?: { plan: 'pro' | 'plus'; period: 'monthly' | 'yearly'; at: number; method: 'crypto' };
  sub?: { plan: 'free' | 'pro' | 'plus'; period: 'monthly' | 'yearly'; since: number; expiresAt?: number; source?: 'giftcard' };
};

export const settings = createStore<Settings>('settings', {
  onboarded: false,
  profile: null,
  theme: 'light',
  watch: ['EUR/USD', 'BTC/USD', 'XAU/USD', 'AAPL', 'GBP/USD'],
  alerts: [],
  notifs: [
    { id: 'n1', title: 'Welcome to BerreX', body: 'Your market desk is live. Explore markets, set alerts and practice in the Demo Arena.', ts: Date.now() - 60000, read: false, kind: 'system' },
  ],
  holdings: [],
  plans: [],
  sample: false,
  hideBalance: false,
  haptics: true,
  tips: true,
  lessons: [],
  brokerUrl: 'https://www.exness.com/',
  lastTip: 0,
  autoSignal: { on: false, min: 80 },
});
export const useSettings = () => settings.use();

export const AVATARS = ['#FFDD2A', '#111111', '#22B04B', '#7C5CFF', '#FF6B6B', '#2DA8FF', '#FF9F1C', '#12B5A6'];

export function seedSample() {
  const now = Date.now();
  settings.set({
    sample: true,
    holdings: [
      { id: uid(), sym: 'BTC/USD', qty: 0.12, avg: 91800, created: now - 86400000 * 40 },
      { id: uid(), sym: 'ETH/USD', qty: 1.5, avg: 3210, created: now - 86400000 * 31 },
      { id: uid(), sym: 'XAU/USD', qty: 2, avg: 3610, created: now - 86400000 * 25 },
      { id: uid(), sym: 'AAPL', qty: 25, avg: 205.2, created: now - 86400000 * 19 },
      { id: uid(), sym: 'AMZN', qty: 12, avg: 191.4, created: now - 86400000 * 12 },
      { id: uid(), sym: 'TSLA', qty: 8, avg: 322, created: now - 86400000 * 6 },
    ],
  });
}

export function addNotif(n: Omit<Notif, 'id' | 'ts' | 'read'>) {
  settings.set(s => ({ notifs: [{ ...n, id: uid(), ts: Date.now(), read: false }, ...s.notifs].slice(0, 60) }));
}

export function toggleWatch(sym: string) {
  settings.set(s => ({ watch: s.watch.includes(sym) ? s.watch.filter(x => x !== sym) : [...s.watch, sym] }));
}

export function addAlert(a: Omit<Alert, 'id' | 'created'>) {
  settings.set(s => ({ alerts: [{ ...a, id: uid(), created: Date.now() }, ...s.alerts] }));
}

// price-alert evaluation on each market tick
market.subscribe(() => {
  const { alerts } = settings.get();
  const live = alerts.filter(a => !a.firedAt);
  if (!live.length) return;
  const q = market.get().quotes;
  const hit = live.filter(a => { const p = q[a.sym]?.price; return p !== undefined && (a.cond === 'above' ? p >= a.price : p <= a.price); });
  if (!hit.length) return;
  settings.set(s => ({ alerts: s.alerts.map(a => hit.some(h => h.id === a.id) ? { ...a, firedAt: Date.now() } : a) }));
  for (const a of hit) {
    const body = `${a.sym} crossed ${a.cond} ${fmtPrice(a.sym, a.price)}. Now ${fmtPrice(a.sym, q[a.sym].price)}.`;
    toast.push({ title: 'Price alert hit', body, tone: 'gold', icon: 'bell' });
    addNotif({ title: `${BY_SYM[a.sym].name} alert`, body, kind: 'alert' });
  }
});

export function savePlan(p: Omit<Plan, 'id' | 'created'>) {
  settings.set(s => ({ plans: [{ ...p, id: uid(), created: Date.now() }, ...s.plans].slice(0, 40) }));
}
export function removePlan(id: string) { settings.set(s => ({ plans: s.plans.filter(p => p.id !== id) })); }
