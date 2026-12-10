import { createStore } from './create';
import { market, notionalUsd, pnlUsd, useMarket, fmtPrice, type Quote } from '../engine/market';
import { BY_SYM } from '../engine/instruments';
import { uid } from '../lib/fmt';
import { toast } from './toast';
import { addNotif } from './settings';
import { useMemo } from 'react';

export type Side = 'buy' | 'sell';
export type OrderType = 'market' | 'limit' | 'stop';
export type Pos = { id: string; sym: string; side: Side; size: number; units: number; entry: number; sl?: number; tp?: number; opened: number; type: OrderType; lev: number; margin: number };
export type Pend = { id: string; sym: string; side: Side; type: 'limit' | 'stop'; size: number; units: number; price: number; sl?: number; tp?: number; created: number; lev: number };
export type Reason = 'manual' | 'sl' | 'tp' | 'partial' | 'margin';
export type Trade = { id: string; sym: string; side: Side; size: number; units: number; entry: number; exit: number; pnl: number; opened: number; closed: number; reason: Reason };
export type Demo = { balance: number; start: number; deposits: number; positions: Pos[]; pending: Pend[]; history: Trade[]; curve: { t: number; v: number }[]; lev: number; xp: number };

export const START_BALANCE = 10000;
export const LEVERAGE = [10, 20, 50, 100, 200];

export const demo = createStore<Demo>('demo', {
  balance: START_BALANCE, start: START_BALANCE, deposits: 0, positions: [], pending: [], history: [],
  curve: [{ t: Date.now(), v: START_BALANCE }], lev: 100, xp: 0,
});

export type Account = {
  floating: number; equity: number; used: number; free: number; level: number | null;
  realized: number; wins: number; losses: number; winRate: number; avgWin: number; avgLoss: number; profitFactor: number; best: number; worst: number;
  returnPct: number;
};

export function computeAccount(d: Demo, quotes: Record<string, Quote>): Account {
  let floating = 0, used = 0;
  for (const p of d.positions) {
    const q = quotes[p.sym];
    const mark = q ? (p.side === 'buy' ? q.bid : q.ask) : p.entry;
    floating += pnlUsd(p.sym, p.side, p.units, p.entry, mark, quotes);
    used += p.margin;
  }
  const equity = d.balance + floating;
  const reserved = 0;
  const free = equity - used - reserved;
  const h = d.history;
  const wins = h.filter(t => t.pnl > 0), losses = h.filter(t => t.pnl < 0);
  const gw = wins.reduce((a, t) => a + t.pnl, 0), gl = Math.abs(losses.reduce((a, t) => a + t.pnl, 0));
  return {
    floating, equity, used, free, level: used > 0 ? (equity / used) * 100 : null,
    realized: h.reduce((a, t) => a + t.pnl, 0), wins: wins.length, losses: losses.length,
    winRate: h.length ? (wins.length / h.length) * 100 : 0,
    avgWin: wins.length ? gw / wins.length : 0, avgLoss: losses.length ? -gl / losses.length : 0,
    profitFactor: gl ? gw / gl : gw ? Infinity : 0,
    best: h.length ? Math.max(...h.map(t => t.pnl)) : 0, worst: h.length ? Math.min(...h.map(t => t.pnl)) : 0,
    returnPct: ((equity - d.start - d.deposits) / (d.start + d.deposits)) * 100,
  };
}

export function useDemo() { return demo.use(); }
export function useAccount() {
  const d = demo.use();
  const m = useMarket();
  const acct = useMemo(() => computeAccount(d, m.quotes), [d, m]);
  return { d, acct, quotes: m.quotes };
}

export function markFor(p: { sym: string; side: Side }, quotes: Record<string, Quote>) {
  const q = quotes[p.sym];
  return q ? (p.side === 'buy' ? q.bid : q.ask) : 0;
}
export function posPnl(p: Pos, quotes: Record<string, Quote>) {
  return pnlUsd(p.sym, p.side, p.units, p.entry, markFor(p, quotes) || p.entry, quotes);
}
export function requiredMargin(sym: string, size: number, price: number, lev: number) {
  const i = BY_SYM[sym];
  return notionalUsd(sym, size * i.lotSize, price) / lev;
}

function record(trade: Omit<Trade, 'id'>) {
  demo.set(s => ({ history: [...s.history, { ...trade, id: uid() }].slice(-200), xp: s.xp + Math.max(5, Math.round(Math.abs(trade.pnl) / 10)) }));
}
function pushCurve() {
  const d = demo.get();
  const eq = computeAccount(d, market.get().quotes).equity;
  demo.set(s => ({ curve: [...s.curve, { t: Date.now(), v: eq }].slice(-300) }));
}

export type OrderInput = { sym: string; side: Side; type: OrderType; size: number; price?: number; sl?: number; tp?: number };
export type Result = { ok: true; msg: string } | { ok: false; error: string };

export function validate(inp: OrderInput): string | null {
  const i = BY_SYM[inp.sym];
  const q = market.get().quotes[inp.sym];
  if (!i || !q) return 'Unknown market.';
  if (!Number.isFinite(inp.size) || inp.size < i.minSize) return `Minimum size is ${i.minSize} ${i.sizeLabel}.`;
  const entry = inp.type === 'market' ? (inp.side === 'buy' ? q.ask : q.bid) : inp.price;
  if (entry === undefined || !Number.isFinite(entry) || entry <= 0) return 'Enter a valid entry price.';
  if (inp.type === 'limit' && (inp.side === 'buy' ? entry >= q.ask : entry <= q.bid)) return inp.side === 'buy' ? 'Buy limit must be below the current price.' : 'Sell limit must be above the current price.';
  if (inp.type === 'stop' && (inp.side === 'buy' ? entry <= q.ask : entry >= q.bid)) return inp.side === 'buy' ? 'Buy stop must be above the current price.' : 'Sell stop must be below the current price.';
  if (inp.sl !== undefined && (inp.side === 'buy' ? inp.sl >= entry : inp.sl <= entry)) return 'Stop loss must sit on the losing side of entry.';
  if (inp.tp !== undefined && (inp.side === 'buy' ? inp.tp <= entry : inp.tp >= entry)) return 'Take profit must sit on the winning side of entry.';
  const d = demo.get();
  const acct = computeAccount(d, market.get().quotes);
  const need = requiredMargin(inp.sym, inp.size, entry, d.lev);
  if (need > Math.max(0, acct.free)) return `Not enough free margin. Need ${need.toFixed(2)}, have ${Math.max(0, acct.free).toFixed(2)}.`;
  return null;
}

export function placeOrder(inp: OrderInput): Result {
  const err = validate(inp);
  if (err) return { ok: false, error: err };
  const i = BY_SYM[inp.sym];
  const q = market.get().quotes[inp.sym];
  const d = demo.get();
  const units = inp.size * i.lotSize;
  if (inp.type === 'market') {
    const entry = inp.side === 'buy' ? q.ask : q.bid;
    const pos: Pos = { id: uid(), sym: inp.sym, side: inp.side, size: inp.size, units, entry, sl: inp.sl, tp: inp.tp, opened: Date.now(), type: 'market', lev: d.lev, margin: requiredMargin(inp.sym, inp.size, entry, d.lev) };
    demo.set(s => ({ positions: [pos, ...s.positions] }));
    pushCurve();
    return { ok: true, msg: `${inp.side === 'buy' ? 'Bought' : 'Sold'} ${inp.size} ${i.sizeLabel} of ${inp.sym} at ${fmtPrice(inp.sym, entry)}` };
  }
  const pend: Pend = { id: uid(), sym: inp.sym, side: inp.side, type: inp.type, size: inp.size, units, price: inp.price!, sl: inp.sl, tp: inp.tp, created: Date.now(), lev: d.lev };
  demo.set(s => ({ pending: [pend, ...s.pending] }));
  return { ok: true, msg: `${inp.side === 'buy' ? 'Buy' : 'Sell'} ${inp.type} placed at ${fmtPrice(inp.sym, inp.price!)}` };
}

export function closePosition(id: string, reason: Reason = 'manual', size?: number): number | null {
  const d = demo.get();
  const p = d.positions.find(x => x.id === id);
  if (!p) return null;
  const quotes = market.get().quotes;
  const exit = markFor(p, quotes) || p.entry;
  const closeSize = size && size < p.size ? size : p.size;
  const frac = closeSize / p.size;
  const units = p.units * frac;
  const pnl = pnlUsd(p.sym, p.side, units, p.entry, exit, quotes);
  const partial = closeSize < p.size;
  demo.set(s => ({
    balance: s.balance + pnl,
    positions: partial ? s.positions.map(x => x.id === id ? { ...x, size: x.size - closeSize, units: x.units - units, margin: x.margin * (1 - frac) } : x) : s.positions.filter(x => x.id !== id),
  }));
  record({ sym: p.sym, side: p.side, size: closeSize, units, entry: p.entry, exit, pnl, opened: p.opened, closed: Date.now(), reason: partial ? 'partial' : reason });
  pushCurve();
  return pnl;
}
export function closeAll() {
  const ids = demo.get().positions.map(p => p.id);
  return ids.reduce((sum, id) => sum + (closePosition(id) ?? 0), 0);
}
export function modifyPosition(id: string, sl?: number, tp?: number): string | null {
  const p = demo.get().positions.find(x => x.id === id);
  if (!p) return 'Position not found.';
  const mark = markFor(p, market.get().quotes);
  if (sl !== undefined && (p.side === 'buy' ? sl >= mark : sl <= mark)) return 'Stop loss must stay on the losing side of the current price.';
  if (tp !== undefined && (p.side === 'buy' ? tp <= mark : tp >= mark)) return 'Take profit must stay on the winning side of the current price.';
  demo.set(s => ({ positions: s.positions.map(x => x.id === id ? { ...x, sl, tp } : x) }));
  return null;
}
export function cancelPending(id: string) { demo.set(s => ({ pending: s.pending.filter(p => p.id !== id) })); }
export function topUp(amount: number) {
  demo.set(s => ({ balance: s.balance + amount, deposits: s.deposits + amount }));
  pushCurve();
}
export function setLeverage(lev: number) { demo.set({ lev }); }
export function resetDemo() {
  demo.set({ balance: START_BALANCE, start: START_BALANCE, deposits: 0, positions: [], pending: [], history: [], curve: [{ t: Date.now(), v: START_BALANCE }], xp: 0 });
}

let n = 0;
market.subscribe(() => {
  const d = demo.get();
  if (!d.positions.length && !d.pending.length) { if (++n % 10 === 0) pushCurve(); return; }
  const quotes = market.get().quotes;

  // pending orders
  for (const o of d.pending) {
    const q = quotes[o.sym];
    if (!q) continue;
    const hit = o.side === 'buy' ? (o.type === 'limit' ? q.ask <= o.price : q.ask >= o.price) : (o.type === 'limit' ? q.bid >= o.price : q.bid <= o.price);
    if (!hit) continue;
    const entry = o.side === 'buy' ? q.ask : q.bid;
    const margin = requiredMargin(o.sym, o.size, entry, o.lev);
    const acct = computeAccount(demo.get(), quotes);
    cancelPending(o.id);
    if (margin > acct.free) {
      toast.push({ title: 'Order cancelled', body: `${o.sym} ${o.type} hit but margin was too low.`, tone: 'bad', icon: 'x' });
      continue;
    }
    demo.set(s => ({ positions: [{ id: o.id, sym: o.sym, side: o.side, size: o.size, units: o.units, entry, sl: o.sl, tp: o.tp, opened: Date.now(), type: o.type, lev: o.lev, margin }, ...s.positions] }));
    toast.push({ title: 'Pending order filled', body: `${o.side === 'buy' ? 'Buy' : 'Sell'} ${o.sym} at ${fmtPrice(o.sym, entry)}`, tone: 'gold', icon: 'bolt' });
    addNotif({ title: 'Demo order filled', body: `${o.side} ${o.type} ${o.sym} @ ${fmtPrice(o.sym, entry)}`, kind: 'demo' });
  }

  // SL / TP
  for (const p of demo.get().positions) {
    const q = quotes[p.sym];
    if (!q) continue;
    const mark = p.side === 'buy' ? q.bid : q.ask;
    const sl = p.sl !== undefined && (p.side === 'buy' ? mark <= p.sl : mark >= p.sl);
    const tp = p.tp !== undefined && (p.side === 'buy' ? mark >= p.tp : mark <= p.tp);
    if (sl || tp) {
      const pnl = closePosition(p.id, sl ? 'sl' : 'tp');
      if (pnl !== null) {
        toast.push({ title: sl ? 'Stop loss hit' : 'Take profit hit', body: `${p.sym} closed ${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)}`, tone: pnl >= 0 ? 'ok' : 'bad', icon: sl ? 'shield' : 'target' });
        addNotif({ title: sl ? 'Stop loss triggered' : 'Take profit reached', body: `${p.sym} closed with ${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)}`, kind: 'demo' });
      }
    }
  }

  // margin call
  const acct = computeAccount(demo.get(), quotes);
  if (acct.level !== null && acct.level < 40) {
    const pnl = closeAll();
    toast.push({ title: 'Margin call', body: `Positions were closed automatically (${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)}).`, tone: 'bad', icon: 'info' });
  }
  if (++n % 8 === 0) pushCurve();
});

// achievements are derived from history, never stored
export type Badge = { id: string; title: string; desc: string; icon: 'rocket' | 'trophy' | 'flame' | 'target' | 'shield' | 'layers' | 'bolt' | 'star'; done: boolean; progress: number; goal: number };
export function badges(d: Demo): Badge[] {
  const h = d.history;
  const wins = h.filter(t => t.pnl > 0).length;
  let streak = 0, best = 0;
  for (const t of h) { streak = t.pnl > 0 ? streak + 1 : 0; best = Math.max(best, streak); }
  const assets = new Set(h.map(t => t.sym)).size;
  const realized = h.reduce((a, t) => a + t.pnl, 0);
  const mk = (id: string, title: string, desc: string, icon: Badge['icon'], progress: number, goal: number): Badge => ({ id, title, desc, icon, progress: Math.min(progress, goal), goal, done: progress >= goal });
  return [
    mk('first', 'First steps', 'Close your first trade', 'rocket', h.length, 1),
    mk('ten', 'Getting serious', 'Close 10 trades', 'bolt', h.length, 10),
    mk('win', 'In the green', 'Win a trade', 'star', wins, 1),
    mk('streak', 'On fire', 'Win 3 trades in a row', 'flame', best, 3),
    mk('sl', 'Risk manager', 'Get stopped out by your own stop loss', 'shield', h.filter(t => t.reason === 'sl').length, 1),
    mk('tp', 'Sniper', 'Hit a take profit target', 'target', h.filter(t => t.reason === 'tp').length, 1),
    mk('mix', 'Diversified', 'Trade 4 different markets', 'layers', assets, 4),
    mk('profit', 'Four figures', 'Reach $1,000 realised profit', 'trophy', Math.max(0, realized), 1000),
  ];
}
export function level(xp: number) {
  const lv = Math.floor(Math.sqrt(xp / 40)) + 1;
  const cur = 40 * (lv - 1) ** 2, next = 40 * lv ** 2;
  return { lv, pct: ((xp - cur) / (next - cur)) * 100, next: next - xp };
}
