import { useSyncExternalStore } from 'react';
import { BY_SYM, INSTRUMENTS, type Instrument } from './instruments';

export type Quote = {
  sym: string;
  price: number;
  bid: number;
  ask: number;
  open24: number;
  change: number; // percent vs open24
  high24: number;
  low24: number;
  spark: number[];
  dir: 1 | -1 | 0;
  ts: number;
};
export type Market = { quotes: Record<string, Quote>; tick: number; ts: number };
export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };
export type TF = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';

const TF_MS: Record<TF, number> = { '1m': 6e4, '5m': 3e5, '15m': 9e5, '1h': 36e5, '4h': 144e5, '1d': 864e5 };

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());

const anchors: Record<string, number> = {};
const state: Record<string, Quote> = {};
const lastCandle: Record<string, { bucketStart: number }> = {};

function spread(i: Instrument) { return i.spreadPips * i.pip; }

function initQuote(i: Instrument): Quote {
  const r = rng(hash(i.sym));
  const dayMove = gauss(r) * i.vol * 0.7;
  const start = i.price * (1 + gauss(r) * i.vol * 0.25);
  const open24 = start / (1 + dayMove);
  anchors[i.sym] = start;
  const spark: number[] = [];
  let p = start;
  const back: number[] = [];
  for (let k = 0; k < 48; k++) { back.push(p); p = p / (1 + gauss(r) * i.vol * 0.06); }
  back.reverse();
  spark.push(...back);
  const hi = Math.max(...spark, open24);
  const lo = Math.min(...spark, open24);
  const sp = spread(i);
  return { sym: i.sym, price: start, bid: start - sp / 2, ask: start + sp / 2, open24, change: dayMove * 100, high24: hi, low24: lo, spark, dir: 0, ts: Date.now() };
}
INSTRUMENTS.forEach(i => { state[i.sym] = initQuote(i); });

let snapshot: Market = { quotes: { ...state }, tick: 0, ts: Date.now() };
const listeners = new Set<() => void>();
const candleCache = new Map<string, Candle[]>();

function step(i: Instrument, q: Quote, tick: number): Quote {
  const sigma = (i.vol / Math.sqrt(72000)) * 9;
  const rand = Math.random;
  const z = Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());
  const pull = (anchors[i.sym] - q.price) * 0.0009;
  let p = q.price * (1 + sigma * z) + pull;
  if (!(p > 0)) p = q.price;
  const sp = spread(i);
  const spark = tick % 4 === 0 ? [...q.spark.slice(1), p] : [...q.spark.slice(0, -1), p];
  return {
    ...q, price: p, bid: p - sp / 2, ask: p + sp / 2, change: (p / q.open24 - 1) * 100,
    high24: Math.max(q.high24, p), low24: Math.min(q.low24, p), spark, dir: p > q.price ? 1 : p < q.price ? -1 : 0, ts: Date.now(),
  };
}

function bumpCandles(i: Instrument, p: number) {
  for (const [key, arr] of candleCache) {
    if (!key.startsWith(i.sym + '|')) continue;
    const tf = key.split('|')[1] as TF;
    const ms = TF_MS[tf];
    const last = arr[arr.length - 1];
    const now = Date.now();
    const bucket = Math.floor(now / ms) * ms;
    if (bucket > last.t + ms * 0.0) {
      if (bucket >= last.t + ms) {
        arr.push({ t: bucket, o: last.c, h: Math.max(last.c, p), l: Math.min(last.c, p), c: p, v: 1 });
        if (arr.length > 400) arr.shift();
        continue;
      }
    }
    last.c = p; last.h = Math.max(last.h, p); last.l = Math.min(last.l, p); last.v += 1;
  }
  void lastCandle;
}

let tickNo = 0;
function tickAll() {
  tickNo++;
  const next: Record<string, Quote> = {};
  for (const i of INSTRUMENTS) {
    const q = step(i, state[i.sym], tickNo);
    state[i.sym] = q;
    next[i.sym] = q;
    bumpCandles(i, q.price);
  }
  snapshot = { quotes: next, tick: tickNo, ts: Date.now() };
  listeners.forEach(l => l());
}

let timer: number | undefined;
function start() {
  if (timer !== undefined || typeof window === 'undefined') return;
  timer = window.setInterval(() => { if (!document.hidden) tickAll(); }, 1200);
}
start();

export const market = {
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
  get: () => snapshot,
  quote: (sym: string) => snapshot.quotes[sym],
};

export function useMarket() { return useSyncExternalStore(market.subscribe, market.get); }
export function useQuote(sym: string) { return useMarket().quotes[sym]; }

/** Seeded history anchored to the current price. Last candle stays live. */
export function getCandles(sym: string, tf: TF, count = 90): Candle[] {
  const key = `${sym}|${tf}`;
  const cached = candleCache.get(key);
  if (cached && cached.length >= count) return cached;
  const i = BY_SYM[sym];
  const q = state[sym];
  const ms = TF_MS[tf];
  const r = rng(hash(key));
  const sigma = i.vol * Math.sqrt(ms / 864e5) * 1.1;
  const arr: Candle[] = [];
  let close = q.price;
  const end = Math.floor(Date.now() / ms) * ms;
  const baseVol = 400 + r() * 900;
  for (let k = count - 1; k >= 0; k--) {
    const ret = gauss(r) * sigma;
    const open = close / (1 + ret);
    const wick = Math.abs(gauss(r)) * sigma * 0.55;
    const high = Math.max(open, close) * (1 + wick);
    const low = Math.min(open, close) * (1 - wick * (0.6 + r() * 0.6));
    arr.unshift({ t: end - (count - 1 - k) * ms, o: open, h: high, l: low, c: close, v: baseVol * (0.4 + r() * 1.4) * (1 + Math.abs(ret) / sigma) });
    close = open;
  }
  candleCache.set(key, arr);
  return arr;
}

export type Range = '1D' | '1W' | '1M' | '3M' | '1Y';
export const RANGES: Range[] = ['1D', '1W', '1M', '3M', '1Y'];
const RANGE_CFG: Record<Range, [TF, number]> = { '1D': ['15m', 96], '1W': ['1h', 168], '1M': ['4h', 180], '3M': ['1d', 90], '1Y': ['1d', 260] };
export function getSeries(sym: string, range: Range): { t: number; v: number }[] {
  const [tf, n] = RANGE_CFG[range];
  return getCandles(sym, tf, n).slice(-n).map(c => ({ t: c.t, v: c.c }));
}

/** value of 1 unit of a currency/asset in USD */
export function toUsd(ccy: string, quotes: Record<string, Quote> = snapshot.quotes): number {
  if (ccy === 'USD') return 1;
  if (quotes[`${ccy}/USD`]) return quotes[`${ccy}/USD`].price;
  if (quotes[`USD/${ccy}`]) return 1 / quotes[`USD/${ccy}`].price;
  return 1;
}
/** USD value of `units` of the instrument's base at the given price */
export function notionalUsd(sym: string, units: number, p: number, quotes?: Record<string, Quote>) {
  const i = BY_SYM[sym];
  if (i.cat === 'forex') return units * toUsd(i.base, quotes);
  return units * p * toUsd(i.quote, quotes);
}
/** P/L in USD for a move from entry to exit */
export function pnlUsd(sym: string, side: 'buy' | 'sell', units: number, entry: number, exit: number, quotes?: Record<string, Quote>) {
  const i = BY_SYM[sym];
  return (side === 'buy' ? exit - entry : entry - exit) * units * toUsd(i.quote, quotes);
}

export function fmtPrice(sym: string, p: number) {
  const d = BY_SYM[sym]?.digits ?? 2;
  return p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
