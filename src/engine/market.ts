import { useSyncExternalStore } from 'react';
import { BY_SYM, INSTRUMENTS } from './instruments';

export type Quote = {
  sym: string;
  price: number;
  bid: number;
  ask: number;
  open24: number;
  change: number;
  high24: number;
  low24: number;
  spark: number[];
  dir: 1 | -1 | 0;
  ts: number;
  live: boolean;
};
export type MarketStatus = 'loading' | 'live' | 'error';
export type Market = {
  quotes: Record<string, Quote>;
  tick: number;
  ts: number;
  status: MarketStatus;
  provider: string;
  error?: string;
};
export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };
export type TF = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';

const API = 'https://berrex-data.squashberrypay.workers.dev';
const TF_MS: Record<TF, number> = { '1m': 60000, '5m': 300000, '15m': 900000, '1h': 3600000, '4h': 14400000, '1d': 86400000 };
const listeners = new Set<() => void>();
const candleCache = new Map<string, Candle[]>();
const candleRequests = new Map<string, Promise<Candle[]>>();

function spread(i: (typeof INSTRUMENTS)[number]) { return i.spreadPips * i.pip; }
function initialQuote(i: (typeof INSTRUMENTS)[number]): Quote {
  const mid = i.price;
  const half = spread(i) / 2;
  return {
    sym: i.sym, price: mid, bid: mid - half, ask: mid + half, open24: mid,
    change: 0, high24: mid, low24: mid, spark: [], dir: 0, ts: 0, live: false,
  };
}

const initialQuotes = Object.fromEntries(INSTRUMENTS.map(i => [i.sym, initialQuote(i)])) as Record<string, Quote>;
let snapshot: Market = {
  quotes: initialQuotes, tick: 0, ts: 0, status: 'loading', provider: 'Yahoo Finance',
};

function emit() { listeners.forEach(listener => listener()); }

export const market = {
  subscribe(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener); },
  get: () => snapshot,
  quote: (sym: string) => snapshot.quotes[sym],
  refresh: refreshQuotes,
};

export function useMarket() { return useSyncExternalStore(market.subscribe, market.get); }
export function useQuote(sym: string) { return useMarket().quotes[sym] ?? initialQuotes[sym]; }

async function refreshQuotes() {
  try {
    const response = await fetch(API + '/quotes', { headers: { Accept: 'application/json' }, cache: 'no-store' });
    const body = await response.json();
    if (!response.ok) throw new Error(body?.error || `Market feed returned HTTP ${response.status}`);
    const rows = Array.isArray(body) ? body : body.quotes;
    if (!Array.isArray(rows) || rows.length === 0) throw new Error('The market feed returned no quotes.');

    const next = { ...snapshot.quotes };
    let received = 0;
    for (const row of rows) {
      const sym = String(row.sym || row.symbol || '');
      const instrument = BY_SYM[sym];
      const price = Number(row.price);
      if (!instrument || !Number.isFinite(price) || price <= 0) continue;
      const previous = snapshot.quotes[sym];
      const half = spread(instrument) / 2;
      const open24 = Number(row.open24 ?? row.previousClose) || price;
      const change = Number.isFinite(Number(row.change)) ? Number(row.change) : (price / open24 - 1) * 100;
      const spark = Array.isArray(row.spark) ? row.spark.map(Number).filter((v: number) => Number.isFinite(v) && v > 0).slice(-60) : [];
      next[sym] = {
        sym, price, bid: price - half, ask: price + half, open24, change,
        high24: Number(row.high24) > 0 ? Number(row.high24) : price,
        low24: Number(row.low24) > 0 ? Number(row.low24) : price,
        spark, dir: previous.live ? (price > previous.price ? 1 : price < previous.price ? -1 : 0) : 0,
        ts: Number(row.ts) || Number(body.asOf) || Date.now(), live: true,
      };
      received++;
    }
    if (!received) throw new Error('No supported instruments were returned by the market provider.');
    snapshot = {
      quotes: next, tick: snapshot.tick + 1, ts: Number(body.asOf) || Date.now(),
      status: 'live', provider: body.source || 'Yahoo Finance',
    };
    emit();
  } catch (error) {
    snapshot = {
      ...snapshot,
      status: Object.values(snapshot.quotes).some(q => q.live) ? 'live' : 'error',
      error: error instanceof Error ? error.message : 'Market data is temporarily unavailable.',
    };
    emit();
  }
}

let started = false;
function startMarketFeed() {
  if (started || typeof window === 'undefined') return;
  started = true;
  void refreshQuotes();
  window.setInterval(() => { if (!document.hidden) void refreshQuotes(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshQuotes(); });
}
startMarketFeed();

export function getCandles(sym: string, tf: TF, count = 90): Candle[] {
  return (candleCache.get(`${sym}|${tf}`) ?? []).slice(-count);
}

export async function loadCandles(sym: string, tf: TF, count = 120): Promise<Candle[]> {
  const key = `${sym}|${tf}`;
  const cached = candleCache.get(key);
  if (cached && cached.length >= Math.min(count, 30)) return cached.slice(-count);
  const pending = candleRequests.get(key);
  if (pending) return pending;
  const task = (async () => {
    const url = new URL(API + '/candles');
    url.searchParams.set('symbol', sym);
    url.searchParams.set('timeframe', tf);
    url.searchParams.set('count', String(count));
    const response = await fetch(url.toString(), { headers: { Accept: 'application/json' }, cache: 'no-store' });
    const body = await response.json();
    if (!response.ok) throw new Error(body?.error || `Chart data returned HTTP ${response.status}`);
    const rows = Array.isArray(body) ? body : body.candles;
    if (!Array.isArray(rows)) throw new Error('The chart provider returned an invalid response.');
    const candles = rows.map((row: any) => ({
      t: Number(row.t ?? row.time), o: Number(row.o ?? row.open), h: Number(row.h ?? row.high),
      l: Number(row.l ?? row.low), c: Number(row.c ?? row.close), v: Number(row.v ?? row.volume ?? 0),
    })).filter((c: Candle) => Number.isFinite(c.t) && c.t > 0 && [c.o, c.h, c.l, c.c].every(v => Number.isFinite(v) && v > 0));
    if (!candles.length) throw new Error('No historical candles are available for this market and timeframe.');
    candleCache.set(key, candles.slice(-400));
    emit();
    return candles.slice(-count);
  })();
  candleRequests.set(key, task);
  try { return await task; }
  finally { candleRequests.delete(key); }
}

export type Range = '1D' | '1W' | '1M' | '3M' | '1Y';
export const RANGES: Range[] = ['1D', '1W', '1M', '3M', '1Y'];
const RANGE_CFG: Record<Range, [TF, number]> = {
  '1D': ['15m', 96], '1W': ['1h', 168], '1M': ['4h', 180], '3M': ['1d', 90], '1Y': ['1d', 260],
};
export function rangeTimeframe(range: Range): TF { return RANGE_CFG[range][0]; }
export function getSeries(sym: string, range: Range): { t: number; v: number }[] {
  const [tf, count] = RANGE_CFG[range];
  return getCandles(sym, tf, count).map(c => ({ t: c.t, v: c.c }));
}

/** USD value of one unit of a currency or asset, using the latest accepted market quotes. */
export function toUsd(ccy: string, quotes: Record<string, Quote> = snapshot.quotes): number {
  if (ccy === 'USD') return 1;
  const direct = quotes[`${ccy}/USD`];
  if (direct?.live) return direct.price;
  const inverse = quotes[`USD/${ccy}`];
  if (inverse?.live && inverse.price > 0) return 1 / inverse.price;
  return 1;
}
export function notionalUsd(sym: string, units: number, p: number, quotes?: Record<string, Quote>) {
  const i = BY_SYM[sym];
  if (!i) return 0;
  if (i.cat === 'forex') return units * toUsd(i.base, quotes);
  return units * p * toUsd(i.quote, quotes);
}
export function pnlUsd(sym: string, side: 'buy' | 'sell', units: number, entry: number, exit: number, quotes?: Record<string, Quote>) {
  const i = BY_SYM[sym];
  if (!i) return 0;
  return (side === 'buy' ? exit - entry : entry - exit) * units * toUsd(i.quote, quotes);
}
export function fmtPrice(sym: string, p: number) {
  const d = BY_SYM[sym]?.digits ?? 2;
  return p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
