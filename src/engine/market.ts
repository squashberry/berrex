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
  provider?: 'Yahoo Finance' | 'Biquote' | 'Deriv' | 'BerreX synthetic';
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
const SNAPSHOT_URL = 'https://raw.githubusercontent.com/squashberry/berrex/market-data/quotes.json';
const SHARED_SNAPSHOT_REFRESH_MS = 60 * 1000;
const BIQUOTE_API = 'https://biquote.io/api';
const BIQUOTE_HUB = 'https://biquote.io/hubs/tick';

// Keep a small known-good seed list, then expand it dynamically from
// Biquote's quotedWithinDays=7 symbol catalogue. Only instruments present in
// BerreX are subscribed; everything else continues using Yahoo snapshots.
const BIQUOTE_DEFAULT_TO_APP: Record<string, string> = {
  EURUSD: 'EUR/USD',
  GBPUSD: 'GBP/USD',
  USDJPY: 'USD/JPY',
  AUDUSD: 'AUD/USD',
  USDCAD: 'USD/CAD',
  USDCHF: 'USD/CHF',
  NZDUSD: 'NZD/USD',
  EURGBP: 'EUR/GBP',
  EURJPY: 'EUR/JPY',
  GBPJPY: 'GBP/JPY',
  XAUUSD: 'XAU/USD',
  XAGUSD: 'XAG/USD',
  BTCUSD: 'BTC/USD',
  ETHUSD: 'ETH/USD',
  SOLUSD: 'SOL/USD',
};
let BIQUOTE_TO_APP: Record<string, string> = { ...BIQUOTE_DEFAULT_TO_APP };
let BIQUOTE_SYMBOLS = Object.keys(BIQUOTE_TO_APP);
const BIQUOTE_CATALOG_REFRESH_MS = 12 * 60 * 60 * 1000;

// Explicit ticker translations for instruments whose exchange symbols differ
// from the names commonly used by MT5 CFD feeds. Each alias is accepted only
// when the exact provider symbol exists in Biquote's own catalogue.
const BIQUOTE_SYMBOL_ALIASES: Record<string, string[]> = {
  '^GSPC': ['US500', 'SPX500', 'SP500'],
  '^DJI': ['US30', 'DJI30', 'WS30'],
  '^NDX': ['NAS100', 'US100', 'USTEC'],
  '^FTSE': ['UK100', 'FTSE100'],
  '^GDAXI': ['GER40', 'DE40', 'DAX40'],
  '^FCHI': ['FRA40', 'FR40', 'CAC40'],
  '^N225': ['JPN225', 'JP225', 'NIKKEI225'],
  '^HSI': ['HK50', 'HSI50'],
  '^STOXX50E': ['EU50', 'EUSTX50'],
  '^AXJO': ['AUS200', 'AU200'],
  'CL=F': ['USOIL', 'WTIUSD', 'XTIUSD'],
  'BZ=F': ['UKOIL', 'BRENTUSD', 'XBRUSD'],
  'NG=F': ['NATGAS', 'NGAS', 'XNGUSD'],
  'HG=F': ['COPPER', 'XCUUSD'],
};

type SignalRConnection = {
  on(eventName: string, callback: (payload: any) => void): void;
  onreconnecting(callback: (error?: Error) => void): void;
  onreconnected(callback: (connectionId?: string) => void): void;
  onclose(callback: (error?: Error) => void): void;
  start(): Promise<void>;
  invoke(methodName: string, ...args: any[]): Promise<any>;
};
type SignalRBuilder = {
  withUrl(url: string, options?: { withCredentials?: boolean }): SignalRBuilder;
  withAutomaticReconnect(): SignalRBuilder;
  build(): SignalRConnection;
};
type SignalRGlobal = { HubConnectionBuilder: new () => SignalRBuilder };

declare global {
  interface Window { signalR?: SignalRGlobal; }
}
const TF_MS: Record<TF, number> = { '1m': 60000, '5m': 300000, '15m': 900000, '1h': 3600000, '4h': 14400000, '1d': 86400000 };
const listeners = new Set<() => void>();
const candleCache = new Map<string, Candle[]>();
const candleRequests = new Map<string, Promise<Candle[]>>();
const candleRetryAt = new Map<string, number>();
const candleFetchedAt = new Map<string, number>();
const candleLoadedCount = new Map<string, number>();
const sliceCache = new Map<string, { src: Candle[]; n: number; last: string; out: Candle[] }>();
/** One generous fetch per market and timeframe, so opening the full chart never triggers a second download. */
const MIN_FETCH = 300;
const STALE_MS = 90_000;
const STORE_PREFIX = 'berrex2:cc:';
const STORE_INDEX = 'berrex2:cc:index';
const STORE_MAX = 10;
const STORE_TTL = 24 * 3600 * 1000;

/**
 * Providers (Yahoo especially, for FX) return flat O=H=L=C candles, duplicate
 * timestamps and stale padding while a market is closed. Clean them so charts
 * and indicators see sane, continuous candles.
 */
export function cleanCandles(rows: Candle[], tf: TF): Candle[] {
  const step = TF_MS[tf];
  const out: Candle[] = [];
  for (const r of rows) {
    if (![r.t, r.o, r.h, r.l, r.c].every(Number.isFinite) || r.o <= 0 || r.c <= 0) continue;
    const prev = out[out.length - 1];
    if (prev && r.t <= prev.t) continue;
    let o = r.o;
    const flat = r.o === r.h && r.h === r.l && r.l === r.c;
    // A flat candle that directly follows another one opens where that one closed.
    if (flat && prev && r.t - prev.t <= step * 1.5) o = prev.c;
    out.push({ t: r.t, o, h: Math.max(r.h, o, r.c), l: Math.min(r.l, o, r.c), c: r.c, v: Number.isFinite(r.v) ? r.v : 0 });
  }
  // Drop repeated identical flat candles at the end (closed-market padding), keeping the first.
  const same = (a: Candle, b: Candle) => a.o === a.c && a.h === a.l && a.o === a.h && b.o === b.c && b.h === b.l && b.o === b.h && a.c === b.c;
  while (out.length > 2 && same(out[out.length - 1], out[out.length - 2])) out.pop();
  return out;
}

/** Last-known candles are kept on the device so a chart can paint instantly while fresh data loads. */
function readStoredCandles(key: string): Candle[] | null {
  try {
    const raw = localStorage.getItem(STORE_PREFIX + key);
    if (!raw) return null;
    const { at, rows } = JSON.parse(raw);
    if (!Array.isArray(rows) || !rows.length || Date.now() - Number(at) > STORE_TTL) return null;
    candleFetchedAt.set(key, Number(at) || 0);
    const cleaned = cleanCandles(rows.map((r: number[]) => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] })), (key.split('|')[1] || '15m') as TF);
    return cleaned.length ? cleaned : null;
  } catch { return null; }
}
function storeCandles(key: string, rows: Candle[]) {
  const run = () => {
    try {
      localStorage.setItem(STORE_PREFIX + key, JSON.stringify({ at: Date.now(), rows: rows.slice(-MIN_FETCH).map(c => [c.t, c.o, c.h, c.l, c.c, c.v]) }));
      let idx: string[] = [];
      try { idx = JSON.parse(localStorage.getItem(STORE_INDEX) || '[]'); } catch { idx = []; }
      idx = [...idx.filter(k => k !== key), key];
      while (idx.length > STORE_MAX) { const old = idx.shift()!; localStorage.removeItem(STORE_PREFIX + old); }
      localStorage.setItem(STORE_INDEX, JSON.stringify(idx));
    } catch { /* storage full or blocked: the chart still works */ }
  };
  const w = window as any;
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(run, { timeout: 2000 }); else setTimeout(run, 50);
}
/** Same array back while nothing changed, so charts do not recompute on unrelated ticks. */
function sliceCached(key: string, rows: Candle[], count: number): Candle[] {
  const l = rows[rows.length - 1];
  const sig = `${rows.length}|${l?.t}|${l?.h}|${l?.l}|${l?.c}`;
  const hit = sliceCache.get(key + '#' + count);
  if (hit && hit.src === rows && hit.last === sig) return hit.out;
  const out = rows.slice(-count);
  sliceCache.set(key + '#' + count, { src: rows, n: count, last: sig, out });
  return out;
}
const quoteBatchRequests = new Map<string, Promise<void>>();
let lastSnapshotFetchAt = 0;
let biquoteConnection: SignalRConnection | null = null;
let biquoteConnecting: Promise<void> | null = null;
let biquoteRetryTimer = 0;
let biquoteConnected = false;
let biquoteCatalogLoadedAt = 0;
let biquoteCatalogLoading: Promise<void> | null = null;

// Deriv public market-data stream. This is read-only: no account token or
// trading authorization is requested. One socket multiplexes the full catalogue.
const DERIV_WS_URL = 'wss://api.derivws.com/trading/v1/options/ws/public';
let derivSocket: WebSocket | null = null;
let derivRetryTimer = 0;
let derivRetryDelay = 2000;
let derivRequestId = 0;
let derivActiveSymbols = new Set<string>();
const derivPending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void; timer: number }>();
const DERIV_TF_SECONDS: Record<TF, number> = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1d': 86400 };

const BRX_SYM = 'BRX/USD';
const BRX_DAY = 24 * 60 * 60 * 1000;
const BRX_LAUNCH = Date.UTC(2026, 11, 12);
const BRX_TICK_MS = 1000;

/** Stable pseudo-random values make the same BRX market appear on every device. */
function brxNoise(seed: number): number {
  let x = Math.trunc(seed) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967295;
}

/** Smooth deterministic value noise: random anchors blended between time buckets. */
function brxValueNoise(timestamp: number, period: number, salt: number): number {
  const position = (timestamp - BRX_LAUNCH) / period;
  const bucket = Math.floor(position);
  const fraction = position - bucket;
  const smooth = fraction * fraction * (3 - 2 * fraction);
  const seed = salt * 104729;
  const from = brxNoise(bucket + seed) * 2 - 1;
  const to = brxNoise(bucket + 1 + seed) * 2 - 1;
  return from + (to - from) * smooth;
}

/**
 * Multi-timescale synthetic market movement.
 * There are no repeating sine cycles: short-term changes move with persistent
 * medium-term trends, while slower layers create broader market regimes.
 * The same deterministic model is mirrored by the shared snapshot publisher.
 */
function brxLogMovement(timestamp: number): number {
  return (
    0.000025 * brxValueNoise(timestamp, BRX_TICK_MS, 11) +
    0.00010 * brxValueNoise(timestamp, 5 * BRX_TICK_MS, 23) +
    0.0014 * brxValueNoise(timestamp, 30 * BRX_TICK_MS, 37) +
    0.0030 * brxValueNoise(timestamp, 3 * 60 * 1000, 41) +
    0.0060 * brxValueNoise(timestamp, 15 * 60 * 1000, 53) +
    0.0110 * brxValueNoise(timestamp, 60 * 60 * 1000, 67) +
    0.0180 * brxValueNoise(timestamp, 6 * 60 * 60 * 1000, 79) +
    0.0300 * brxValueNoise(timestamp, BRX_DAY, 97) +
    0.0350 * brxValueNoise(timestamp, 5 * BRX_DAY, 107)
  );
}

function brxPriceAt(timestamp: number): number {
  // Keep the launch quote anchored at exactly $1.00.
  return Math.max(0.5, Math.exp(brxLogMovement(timestamp) - brxLogMovement(BRX_LAUNCH)));
}

function makeBrxQuote(timestamp: number, previous?: Quote): Quote {
  const ts = Math.floor(timestamp / BRX_TICK_MS) * BRX_TICK_MS;
  const price = brxPriceAt(ts);
  const windowStart = Math.max(BRX_LAUNCH, ts - BRX_DAY);
  const open24 = brxPriceAt(windowStart);
  const daySamples = Array.from({ length: 97 }, (_, index) => brxPriceAt(windowStart + (ts - windowStart) * index / 96));
  const spread = price * 0.0002;
  return {
    sym: BRX_SYM,
    price,
    bid: price - spread / 2,
    ask: price + spread / 2,
    open24,
    change: (price / open24 - 1) * 100,
    high24: Math.max(...daySamples),
    low24: Math.min(...daySamples),
    spark: Array.from({ length: 60 }, (_, index) => brxPriceAt(windowStart + (ts - windowStart) * index / 59)),
    dir: previous?.live ? (price > previous.price ? 1 : price < previous.price ? -1 : 0) : 0,
    ts,
    live: true,
    provider: 'BerreX synthetic',
  };
}

function makeBrxCandles(tf: TF, count: number, timestamp = Date.now()): Candle[] {
  const step = TF_MS[tf];
  const total = Math.max(1, Math.min(400, Math.floor(count)));
  const lastBucket = Math.floor(timestamp / step) * step;
  // BRX is synthetic, so it can provide clearly-disclosed generated history
  // before launch. This gives long timeframes and indicators enough candles
  // without presenting the data as real exchange history.
  const historyStart = BRX_LAUNCH - 365 * BRX_DAY;
  const firstBucket = Math.floor(historyStart / step) * step;
  const firstVisible = Math.max(firstBucket, lastBucket - (total - 1) * step);
  const available = Math.max(1, Math.floor((lastBucket - firstVisible) / step) + 1);
  return Array.from({ length: available }, (_, index) => {
    const start = firstVisible + index * step;
    const candleEnd = Math.min(timestamp, start + step - 1);
    const samples = Array.from({ length: 9 }, (_, sample) =>
      brxPriceAt(start + Math.floor((candleEnd - start) * sample / 8)));
    const bucket = Math.floor(start / step);
    return {
      t: start,
      o: samples[0],
      h: Math.max(...samples),
      l: Math.min(...samples),
      c: samples[samples.length - 1],
      v: Math.round((8000 + brxNoise(bucket + 731) * 34000) * (step / 3600000)),
    };
  });
}


function initialQuote(i: (typeof INSTRUMENTS)[number]): Quote {
  if (i.simulated) return makeBrxQuote(Date.now());
  return {
    sym: i.sym, price: 0, bid: 0, ask: 0, open24: 0,
    change: 0, high24: 0, low24: 0, spark: [], dir: 0, ts: 0, live: false,
  };
}

const initialQuotes = Object.fromEntries(INSTRUMENTS.map(i => [i.sym, initialQuote(i)])) as Record<string, Quote>;
let snapshot: Market = {
  quotes: initialQuotes, tick: 0, ts: 0, status: 'loading', provider: 'Yahoo Finance',
};

/**
 * Quote ticks arrive many times a second across ~160 markets. Notifying every
 * subscriber on each one makes phones redraw charts and lists constantly, so
 * updates are batched: at most one notification every EMIT_GAP ms.
 */
const EMIT_GAP = 300;
let lastEmitAt = 0;
let emitTimer = 0;
function flushEmit() { emitTimer = 0; lastEmitAt = Date.now(); listeners.forEach(listener => listener()); }
function emit() {
  if (emitTimer) return;
  const wait = EMIT_GAP - (Date.now() - lastEmitAt);
  if (wait <= 0) flushEmit();
  else emitTimer = window.setTimeout(flushEmit, wait);
}

function updateBrxQuote() {
  const previous = snapshot.quotes[BRX_SYM];
  if (!previous) return;
  const quote = makeBrxQuote(Date.now(), previous);
  if (quote.ts === previous.ts) return;
  snapshot = {
    ...snapshot,
    quotes: { ...snapshot.quotes, [BRX_SYM]: quote },
    tick: snapshot.tick + 1,
    ts: Math.max(snapshot.ts, quote.ts),
  };
  updateCachedCandles(BRX_SYM, quote);
  emit();
}

function updateCachedCandles(sym: string, quote: Quote) {
  if (!quote.live || quote.price <= 0 || quote.ts <= 0) return;
  for (const [key, rows] of candleCache) {
    if (!key.startsWith(sym + '|') || !rows.length) continue;
    const tf = key.split('|')[1] as TF;
    const ms = TF_MS[tf];
    const last = rows[rows.length - 1];
    if (quote.ts < last.t) continue;
    // Align to the provider's own candle grid (anchored on the last candle), not to the epoch.
    if (quote.ts >= last.t + ms) {
      const bucket = last.t + Math.floor((quote.ts - last.t) / ms) * ms;
      rows.push({ t: bucket, o: last.c, h: Math.max(last.c, quote.price), l: Math.min(last.c, quote.price), c: quote.price, v: 0 });
      if (rows.length > 400) rows.shift();
    } else {
      last.h = Math.max(last.h, quote.price);
      last.l = Math.min(last.l, quote.price);
      last.c = quote.price;
    }
  }
}

export const market = {
  subscribe(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener); },
  get: () => snapshot,
  quote: (sym: string) => snapshot.quotes[sym],
  refresh: refreshQuotes,
  refreshSymbols,
  refreshSymbol,
};

export function useMarket() { return useSyncExternalStore(market.subscribe, market.get); }
/** Re-renders only when this symbol's own quote changes, not on every market tick. */
export function useQuote(sym: string) {
  const key = BY_SYM[sym] ? sym : INSTRUMENTS[0].sym;
  return useSyncExternalStore(market.subscribe, () => snapshot.quotes[key] ?? initialQuotes[key]);
}

function acceptQuoteResponse(body: any) {
  const rows = Array.isArray(body) ? body : body?.quotes;
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('The market feed returned no quotes.');

  const next = { ...snapshot.quotes };
  let received = 0;
  for (const row of rows) {
    const sym = String(row.sym || row.symbol || '');
    const instrument = BY_SYM[sym];
    const price = Number(row.price);
    if (!instrument || !Number.isFinite(price) || price <= 0) continue;
    const previous = snapshot.quotes[sym];
    const quoteTs = Number(row.ts) || Number(body.asOf) || Date.now();
    // A fresh Biquote quote wins over the periodic snapshot even if the
    // snapshot batch timestamp is later than the upstream tick timestamp.
    if (previous.provider === 'Biquote' && Date.now() - previous.ts < 5 * 60 * 1000) continue;
    const open24 = Number(row.open24 ?? row.previousClose) || price;
    const change = Number.isFinite(Number(row.change)) ? Number(row.change) : (price / open24 - 1) * 100;
    const spark = Array.isArray(row.spark)
      ? row.spark.map(Number).filter((v: number) => Number.isFinite(v) && v > 0).slice(-60)
      : [];
    const quote: Quote = {
      sym, price,
      bid: Number(row.bid) > 0 ? Number(row.bid) : price,
      ask: Number(row.ask) > 0 ? Number(row.ask) : price,
      open24, change,
      high24: Number(row.high24) > 0 ? Number(row.high24) : price,
      low24: Number(row.low24) > 0 ? Number(row.low24) : price,
      spark: spark.length ? spark : [price],
      dir: previous.live ? (price > previous.price ? 1 : price < previous.price ? -1 : 0) : 0,
      ts: quoteTs, live: true, provider: instrument.simulated ? 'BerreX synthetic' : 'Yahoo Finance',
    };
    next[sym] = quote;
    updateCachedCandles(sym, quote);
    received++;
  }
  if (!received) throw new Error('No supported instruments were returned by the market provider.');
  const failures = Array.isArray(body.failures) ? body.failures.length : 0;
  const hasBiquote = Object.values(next).some(q => q.provider === 'Biquote');
  snapshot = {
    quotes: next, tick: snapshot.tick + 1, ts: Math.max(Number(body.asOf) || Date.now(), snapshot.ts || 0),
    status: 'live', provider: hasBiquote ? 'Biquote live + Yahoo Finance fallback' : (body.source || 'Yahoo Finance'),
    error: failures ? `${failures} instrument(s) were not returned by the provider.` : undefined,
  };
  emit();
}

function parseBiquoteTimestamp(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value > 1e12 ? value : value > 1e9 ? value * 1000 : 0;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric > 1e12 ? numeric : numeric > 1e9 ? numeric * 1000 : 0;
  }
  return 0;
}

function applyBiquoteTick(row: any): boolean {
  const providerSymbol = String(row?.symbol || row?.name || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const sym = BIQUOTE_TO_APP[providerSymbol];
  if (!sym || row?.stale === true) return false;

  const ageSeconds = Number(row?.quoteAgeSeconds);
  if (Number.isFinite(ageSeconds) && ageSeconds > 120) return false;

  const bidValue = Number(row?.bid);
  const askValue = Number(row?.ask);
  const midValue = Number(row?.mid);
  const price = midValue > 0 ? midValue
    : bidValue > 0 && askValue > 0 ? (bidValue + askValue) / 2
    : Number(row?.price);
  if (!Number.isFinite(price) || price <= 0) return false;

  const ts = parseBiquoteTimestamp(row?.timestamp ?? row?.ts ?? row?.lastQuoteAt);
  if (ts && Date.now() - ts > 5 * 60 * 1000) return false;

  const previous = snapshot.quotes[sym];
  if (previous.provider === 'Biquote' && ts && ts < previous.ts) return false;

  const reportedChange = row?.dayDiffPercent !== undefined && row?.dayDiffPercent !== null
    ? Number(row.dayDiffPercent) : NaN;
  const suppliedOpen = Number(row?.open24 ?? row?.dayOpen);
  const open24 = suppliedOpen > 0 ? suppliedOpen
    : Number.isFinite(reportedChange) && 1 + reportedChange / 100 > 0
      ? price / (1 + reportedChange / 100)
      : previous.open24 > 0 ? previous.open24 : price;
  const change = Number.isFinite(reportedChange) ? reportedChange : (price / open24 - 1) * 100;
  const suppliedHigh = Number(row?.high24 ?? row?.high);
  const suppliedLow = Number(row?.low24 ?? row?.low);
  const high24 = suppliedHigh > 0 ? suppliedHigh : Math.max(previous.high24 || price, price);
  const low24 = suppliedLow > 0 ? suppliedLow : previous.low24 > 0 ? Math.min(previous.low24, price) : price;
  const bid = bidValue > 0 ? bidValue : price;
  const ask = askValue > 0 ? askValue : price;
  const spark = previous.spark.length && previous.price === price
    ? previous.spark : [...previous.spark, price].slice(-60);

  const quote = {
    ...previous, sym, price, bid, ask, open24, change, high24, low24, spark,
    dir: previous.live ? (price > previous.price ? 1 : price < previous.price ? -1 : 0) as 1 | -1 | 0 : 0,
    ts: ts || Date.now(), live: true, provider: 'Biquote' as const,
  };
  snapshot = {
    ...snapshot,
    quotes: { ...snapshot.quotes, [sym]: quote },
    tick: snapshot.tick + 1,
    ts: Math.max(snapshot.ts || 0, quote.ts),
    status: 'live',
    provider: `Biquote live (${BIQUOTE_SYMBOLS.length} matched) + Yahoo Finance fallback`,
    error: undefined,
  };
  updateCachedCandles(sym, quote);
  emit();
  return true;
}

function extractBiquoteRows(body: any): any[] {
  if (Array.isArray(body)) return body;
  for (const key of ['quotes', 'items', 'ticks', 'data']) {
    const value = body?.[key];
    if (Array.isArray(value)) return value;
    if (value && typeof value === 'object') {
      if (value.symbol) return [value];
      return Object.entries(value).map(([symbol, row]: [string, any]) =>
        row && typeof row === 'object' ? { symbol, ...row } : null
      ).filter(Boolean);
    }
  }
  if (body && typeof body === 'object' && body.symbol) return [body];
  return [];
}

function normalizeBiquoteSymbol(value: unknown): string {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function symbolCatalogueRows(body: any): any[] {
  if (Array.isArray(body)) return body;
  for (const key of ['symbols', 'items', 'data', 'results']) {
    if (Array.isArray(body?.[key])) return body[key];
  }
  return [];
}

async function discoverBiquoteSymbols(force = false): Promise<void> {
  if (!force && Date.now() - biquoteCatalogLoadedAt < BIQUOTE_CATALOG_REFRESH_MS) return;
  if (biquoteCatalogLoading) return biquoteCatalogLoading;

  const task = (async () => {
    try {
      const url = new URL(BIQUOTE_API + '/symbols');
      // This remains populated through weekends and ordinary market closures.
      url.searchParams.set('quotedWithinDays', '7');
      const response = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'omit',
      });
      if (!response.ok) throw new Error(`Biquote symbol catalogue returned HTTP ${response.status}`);

      const rows = symbolCatalogueRows(await response.json());
      if (!rows.length) throw new Error('Biquote returned an empty symbol catalogue.');

      const providerNames = new Map<string, string>();
      for (const row of rows) {
        const name = String(row?.name ?? row?.symbol ?? '').trim();
        const normalized = normalizeBiquoteSymbol(name);
        if (name && normalized && !providerNames.has(normalized)) providerNames.set(normalized, name);
      }

      const nextMap: Record<string, string> = Object.fromEntries(
        Object.entries(BIQUOTE_DEFAULT_TO_APP).map(([name, sym]) => [normalizeBiquoteSymbol(name), sym])
      );
      const nextSymbols = [...Object.keys(BIQUOTE_DEFAULT_TO_APP)];
      const claimedAppSymbols = new Set(Object.values(nextMap));

      for (const instrument of INSTRUMENTS) {
        if (instrument.simulated) continue;
        const candidates = [
          instrument.sym,
          ...(BIQUOTE_SYMBOL_ALIASES[instrument.sym] ?? []),
        ];
        // Some stock CFD catalogues append the listing venue to a familiar ticker.
        if (instrument.cat === 'stocks') {
          candidates.push(`${instrument.sym}.US`, `${instrument.sym}.NASDAQ`, `${instrument.sym}.NYSE`);
        }

        let providerName = '';
        for (const candidate of candidates) {
          providerName = providerNames.get(normalizeBiquoteSymbol(candidate)) ?? '';
          if (providerName) break;
        }
        const providerKey = normalizeBiquoteSymbol(providerName);
        if (!providerKey || claimedAppSymbols.has(instrument.sym)) continue;
        if (Object.prototype.hasOwnProperty.call(nextMap, providerKey)) continue;

        nextMap[providerKey] = instrument.sym;
        nextSymbols.push(providerName);
        claimedAppSymbols.add(instrument.sym);
      }

      // Never replace a working seed map with an empty or implausibly small result.
      if (nextSymbols.length >= Object.keys(BIQUOTE_DEFAULT_TO_APP).length) {
        BIQUOTE_TO_APP = nextMap;
        BIQUOTE_SYMBOLS = nextSymbols;
      }
      biquoteCatalogLoadedAt = Date.now();
    } catch {
      // Keep the known-good seed symbols; Yahoo remains the fallback for all others.
      biquoteCatalogLoadedAt = Date.now();
    }
  })();

  biquoteCatalogLoading = task;
  try { await task; }
  finally { if (biquoteCatalogLoading === task) biquoteCatalogLoading = null; }
}

async function seedBiquotePrices() {
  try {
    const url = new URL(BIQUOTE_API + '/latest');
    BIQUOTE_SYMBOLS.forEach(symbol => url.searchParams.append('symbols', symbol));
    const response = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!response.ok) return;
    const body = await response.json();
    extractBiquoteRows(body).forEach(applyBiquoteTick);
  } catch {
    // The Yahoo snapshot remains available when the provider's REST seed is unavailable.
  }
}

function scheduleBiquoteReconnect(delay = 10000) {
  if (typeof window === 'undefined' || document.hidden || biquoteRetryTimer) return;
  biquoteRetryTimer = window.setTimeout(() => {
    biquoteRetryTimer = 0;
    void startBiquoteStream();
  }, delay);
}

async function startBiquoteStream(): Promise<void> {
  if (typeof window === 'undefined' || document.hidden || biquoteConnection || biquoteConnecting) return;
  const signalR = window.signalR;
  if (!signalR?.HubConnectionBuilder) {
    scheduleBiquoteReconnect(4000);
    return;
  }

  // Discover the full set of BerreX instruments that Biquote actually carries.
  await discoverBiquoteSymbols();
  if (!BIQUOTE_SYMBOLS.length) return;

  const connection = new signalR.HubConnectionBuilder()
    // Biquote's public hub does not use cookies; avoid SignalR's default
    // credentialed CORS negotiation request.
    .withUrl(BIQUOTE_HUB, { withCredentials: false })
    .withAutomaticReconnect()
    .build();
  biquoteConnection = connection;

  connection.on('ReceiveTick', (payload: any) => {
    if (Array.isArray(payload)) payload.forEach(applyBiquoteTick);
    else applyBiquoteTick(payload);
  });
  connection.onreconnecting(() => {
    biquoteConnected = false;
  });
  connection.onreconnected(async () => {
    try {
      // SignalR drops subscriptions on reconnect, so refresh the catalogue and
      // subscribe again to the current complete matched set.
      await discoverBiquoteSymbols(true);
      await connection.invoke('Subscribe', BIQUOTE_SYMBOLS);
      biquoteConnected = true;
      await seedBiquotePrices();
    } catch {
      biquoteConnected = false;
    }
  });
  connection.onclose(() => {
    if (biquoteConnection === connection) biquoteConnection = null;
    biquoteConnected = false;
    scheduleBiquoteReconnect();
  });

  const task = (async () => {
    try {
      await connection.start();
      await connection.invoke('Subscribe', BIQUOTE_SYMBOLS);
      biquoteConnected = true;
      await seedBiquotePrices();
    } catch {
      if (biquoteConnection === connection) biquoteConnection = null;
      biquoteConnected = false;
      scheduleBiquoteReconnect();
    }
  })();
  biquoteConnecting = task;
  try { await task; }
  finally { if (biquoteConnecting === task) biquoteConnecting = null; }
}

async function requestQuoteBatch(_symbols?: string[], force = false): Promise<void> {
  if (!force && Date.now() - lastSnapshotFetchAt < SHARED_SNAPSHOT_REFRESH_MS) return;
  const key = '__shared_snapshot__';
  const pending = quoteBatchRequests.get(key);
  if (pending) return pending;

  const task = (async () => {
    try {
      // All visitors read the same centrally refreshed 161-instrument file.
      // A minute-sized cache key lets the CDN reuse one copy for everyone
      // during that minute while avoiding a long browser-side stale cache.
      const url = new URL(SNAPSHOT_URL);
      url.searchParams.set('v', String(Math.floor(Date.now() / 60000)));
      const response = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        cache: 'default',
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error || `Shared market feed returned HTTP ${response.status}`);
      acceptQuoteResponse(body);
      lastSnapshotFetchAt = Date.now();
    } catch (error) {
      snapshot = {
        ...snapshot,
        status: Object.values(snapshot.quotes).some(q => q.live) ? 'live' : 'error',
        error: error instanceof Error ? error.message : 'Market data is temporarily unavailable.',
      };
      emit();
    }
  })();
  quoteBatchRequests.set(key, task);
  try { await task; }
  finally { quoteBatchRequests.delete(key); }
}

async function refreshQuotes() {
  return requestQuoteBatch(undefined, false);
}

/** Categories and detail pages now read from the same shared all-market snapshot. */
export async function refreshSymbols(_symbols: string[]) {
  return requestQuoteBatch();
}

/** The full catalogue is refreshed centrally; this remains for existing callers. */
export async function refreshSymbol(_sym: string) {
  return requestQuoteBatch();
}


function isDerivSynthetic(row: any): boolean {
  const marketName = String(row?.market ?? '').toLowerCase();
  const submarket = String(row?.submarket ?? '').toLowerCase();
  const subgroup = String(row?.subgroup ?? '').toLowerCase();
  const symbolType = String(row?.underlying_symbol_type ?? '').toLowerCase();
  const display = String(row?.underlying_symbol_name ?? row?.display_name ?? '').toLowerCase();
  const symbol = String(row?.underlying_symbol ?? row?.symbol ?? '').toLowerCase();

  // The current Deriv API schema calls the code "underlying_symbol" and
  // the label "underlying_symbol_name". Keep legacy field support as well.
  return marketName.includes('synthetic')
    || submarket.includes('synthetic')
    || subgroup.includes('synthetic')
    || symbolType.includes('synthetic')
    || submarket.includes('derived')
    || /volatility|boom|crash|step index|jump index|range break|drift|skew|dex|multi step|trek|daily reset/.test(display)
    || /^(1hz)?(volatility|boom|crash|step|jump|range|drift|skew|dex|trek|r_\\d|jd\\d|stp)/.test(symbol);
}

function addDerivInstrument(row: any): string | null {
  const providerSymbol = String(row?.underlying_symbol ?? row?.symbol ?? '').trim();
  if (!providerSymbol || !isDerivSynthetic(row)) return null;
  const sym = providerSymbol;
  if (!BY_SYM[sym]) {
    const display = String(row?.underlying_symbol_name ?? row?.display_name ?? providerSymbol).trim();
    const pipSize = Number(row?.pip_size);
    const digits = Number.isFinite(pipSize) && pipSize > 0 && pipSize < 1
      ? Math.max(0, Math.min(10, Math.round(-Math.log10(pipSize))))
      : Number.isFinite(pipSize) && pipSize >= 0 && pipSize <= 10 ? pipSize : 2;
    const instrument = {
      sym, name: display, cat: 'synthetics' as const, base: display, quote: 'USD',
      price: 0, vol: 0.03, digits, pip: Math.pow(10, -digits), spreadPips: 0,
      lotSize: 1, sizeLabel: 'contracts', minSize: 1, step: 1, defaultSize: 1,
      color: '#2563EB', ink: '#fff', glyph: display.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'SYN',
      providerSymbol, source: 'Deriv' as const,
    };
    INSTRUMENTS.push(instrument);
    BY_SYM[sym] = instrument;
    snapshot = { ...snapshot, quotes: { ...snapshot.quotes, [sym]: {
      sym, price: 0, bid: 0, ask: 0, open24: 0, change: 0, high24: 0, low24: 0,
      spark: [], dir: 0, ts: 0, live: false, provider: 'Deriv',
    } }, tick: snapshot.tick + 1 };
    emit();
  }
  derivActiveSymbols.add(providerSymbol);
  return sym;
}

function applyDerivTick(row: any) {
  const providerSymbol = String(row?.symbol ?? '');
  const sym = providerSymbol && BY_SYM[providerSymbol]?.source === 'Deriv' ? providerSymbol : null;
  const price = Number(row?.quote);
  if (!sym || !Number.isFinite(price) || price <= 0) return;
  const previous = snapshot.quotes[sym];
  const ts = Number(row?.epoch) > 0 ? Number(row.epoch) * 1000 : Date.now();
  if (previous?.live && ts < previous.ts) return;
  const dayOpen = previous?.open24 > 0 ? previous.open24 : price;
  const quote: Quote = {
    sym, price, bid: price, ask: price, open24: dayOpen,
    change: (price / dayOpen - 1) * 100,
    high24: Math.max(previous?.high24 ?? price, price),
    low24: previous?.low24 > 0 ? Math.min(previous.low24, price) : price,
    spark: previous?.spark?.length ? [...previous.spark, price].slice(-60) : [price],
    dir: previous?.live ? (price > previous.price ? 1 : price < previous.price ? -1 : 0) : 0,
    ts, live: true, provider: 'Deriv',
  };
  snapshot = { ...snapshot, quotes: { ...snapshot.quotes, [sym]: quote },
    tick: snapshot.tick + 1, ts: Math.max(snapshot.ts || 0, ts), status: 'live',
    provider: 'Deriv synthetic indices + existing market feeds' };
  updateCachedCandles(sym, quote);
  emit();
}

function derivSend(payload: Record<string, any>, timeoutMs = 12000): Promise<any> {
  return new Promise((resolve, reject) => {
    const ws = derivSocket;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      reject(new Error('Deriv market-data connection is not ready.'));
      return;
    }
    const req_id = ++derivRequestId;
    const timer = window.setTimeout(() => {
      derivPending.delete(req_id);
      reject(new Error('Deriv market-data request timed out.'));
    }, timeoutMs);
    derivPending.set(req_id, { resolve, reject, timer });
    ws.send(JSON.stringify({ ...payload, req_id }));
  });
}

function handleDerivMessage(message: any) {
  if (message?.req_id && derivPending.has(Number(message.req_id))) {
    const pending = derivPending.get(Number(message.req_id))!;
    derivPending.delete(Number(message.req_id));
    window.clearTimeout(pending.timer);
    if (message.error) pending.reject(new Error(String(message.error.message || 'Deriv request failed.')));
    else pending.resolve(message);
  }
  if (message?.msg_type === 'active_symbols' && Array.isArray(message.active_symbols)) {
    const symbols: string[] = [];
    for (const row of message.active_symbols) {
      const sym = addDerivInstrument(row);
      if (sym) symbols.push(sym);
    }
    // The Deriv ticks schema takes one symbol per subscription request.
    // Multiplex all subscriptions over this single WebSocket connection.
    for (const symbol of symbols) {
      try { derivSocket?.send(JSON.stringify({ ticks: symbol, subscribe: 1 })); } catch { /* reconnect handles it */ }
    }
  }
  if (message?.msg_type === 'tick' && message.tick) applyDerivTick(message.tick);
}

function scheduleDerivReconnect() {
  if (typeof window === 'undefined' || document.hidden || derivRetryTimer) return;
  const delay = derivRetryDelay;
  derivRetryDelay = Math.min(30000, Math.round(derivRetryDelay * 1.7));
  derivRetryTimer = window.setTimeout(() => {
    derivRetryTimer = 0;
    startDerivStream();
  }, delay);
}

function startDerivStream() {
  if (typeof window === 'undefined' || document.hidden || derivSocket
    && (derivSocket.readyState === WebSocket.OPEN || derivSocket.readyState === WebSocket.CONNECTING)) return;
  try {
    const ws = new WebSocket(DERIV_WS_URL);
    derivSocket = ws;
    ws.onopen = () => {
      derivRetryDelay = 2000;
      ws.send(JSON.stringify({ active_symbols: 'full', req_id: ++derivRequestId }));
    };
    ws.onmessage = event => {
      try { handleDerivMessage(JSON.parse(String(event.data))); } catch { /* ignore malformed provider frames */ }
    };
    ws.onerror = () => { /* onclose schedules reconnect */ };
    ws.onclose = () => {
      if (derivSocket === ws) derivSocket = null;
      for (const [id, pending] of derivPending) {
        window.clearTimeout(pending.timer);
        pending.reject(new Error('Deriv market-data connection closed.'));
        derivPending.delete(id);
      }
      scheduleDerivReconnect();
    };
  } catch {
    derivSocket = null;
    scheduleDerivReconnect();
  }
}

async function fetchDerivCandles(sym: string, tf: TF, count: number): Promise<Candle[]> {
  const instrument = BY_SYM[sym];
  if (!instrument?.providerSymbol) throw new Error('This is not a Deriv synthetic index.');
  if (!derivSocket || derivSocket.readyState !== WebSocket.OPEN) {
    startDerivStream();
    const deadline = Date.now() + 10000;
    while ((!derivSocket || derivSocket.readyState !== WebSocket.OPEN) && Date.now() < deadline) {
      await new Promise(resolve => window.setTimeout(resolve, 150));
    }
  }
  const response = await derivSend({
    ticks_history: instrument.providerSymbol, style: 'candles',
    granularity: DERIV_TF_SECONDS[tf], count: Math.max(2, Math.min(500, count)),
    end: 'latest',
  });
  const rows = Array.isArray(response?.candles) ? response.candles : [];
  return rows.map((row: any) => ({
    t: Number(row.epoch) * 1000, o: Number(row.open), h: Number(row.high),
    l: Number(row.low), c: Number(row.close), v: 0,
  })).filter((c: Candle) => Number.isFinite(c.t) && c.t > 0
    && [c.o, c.h, c.l, c.c].every(v => Number.isFinite(v) && v > 0))
    .sort((a: Candle, b: Candle) => a.t - b.t);
}

let started = false;
function startMarketFeed() {
  if (started || typeof window === 'undefined') return;
  started = true;
  updateBrxQuote();
  void refreshQuotes();
  void startBiquoteStream();
  startDerivStream();
  // BRX's synthetic quote is recalculated locally every second.
  // This does not fetch data or consume Cloudflare requests.
  window.setInterval(() => {
    if (document.hidden) return;
    updateBrxQuote();
  }, BRX_TICK_MS);

  // Keep the shared all-market snapshot refresh on its existing schedule.
  window.setInterval(() => {
    if (document.hidden) return;
    if (Date.now() - lastSnapshotFetchAt >= SHARED_SNAPSHOT_REFRESH_MS) void refreshQuotes();
  }, 15000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      updateBrxQuote();
      if (Date.now() - lastSnapshotFetchAt >= SHARED_SNAPSHOT_REFRESH_MS) void refreshQuotes();
      void startBiquoteStream();
      startDerivStream();
    }
  });
}
startMarketFeed();

/** Real assets load provider OHLC; BRX candles are generated locally from its deterministic simulated market. */
export function getCandles(sym: string, tf: TF, count = 90): Candle[] {
  if (BY_SYM[sym]?.simulated) return makeBrxCandles(tf, count);
  const key = `${sym}|${tf}`;
  let cached = candleCache.get(key);
  if (!cached?.length) {
    const stored = readStoredCandles(key);
    if (stored) { candleCache.set(key, stored); cached = stored; }
  }
  if (!cached || !cached.length) {
    if ((candleRetryAt.get(key) ?? 0) <= Date.now()) void loadCandles(sym, tf, count).catch(() => undefined);
    const q = snapshot.quotes[sym];
    if (q?.live) return [{ t: q.ts, o: q.price, h: q.price, l: q.price, c: q.price, v: 0 }];
    return [];
  }
  // Stale or restored-from-device history is shown now and refreshed quietly behind it.
  if (Date.now() - (candleFetchedAt.get(key) ?? 0) > STALE_MS && !candleRequests.has(key) && (candleRetryAt.get(key) ?? 0) <= Date.now()) {
    void loadCandles(sym, tf, count, true).catch(() => undefined);
  }
  return sliceCached(key, cached, count);
}

/** Warm the cache before the chart is opened (list taps, Home). */
export function prefetchCandles(sym: string, tf: TF = '15m') { if (BY_SYM[sym]) getCandles(sym, tf, 1); }

export async function loadCandles(sym: string, tf: TF, count = 120, force = false): Promise<Candle[]> {
  if (BY_SYM[sym]?.simulated) return makeBrxCandles(tf, count);
  const key = `${sym}|${tf}`;
  const cached = candleCache.get(key);
  const want = Math.max(count, MIN_FETCH);
  // AI requests 120+ bars; a short chart cache must not masquerade as full history.
  if (!force && cached && (cached.length >= count || (candleLoadedCount.get(key) ?? 0) >= count) && Date.now() - (candleFetchedAt.get(key) ?? 0) <= STALE_MS * 4) return cached.slice(-count);
  const pending = candleRequests.get(key);
  if (pending) return pending;
  if ((candleRetryAt.get(key) ?? 0) > Date.now()) return cached?.slice(-count) ?? [];
  const task = (async () => {
    try {
      if (BY_SYM[sym]?.source === 'Deriv') {
        const candles = cleanCandles(await fetchDerivCandles(sym, tf, want), tf);
        if (!candles.length) throw new Error('Deriv has no candle history for this index and timeframe.');
        candleCache.set(key, candles.slice(-400));
        candleFetchedAt.set(key, Date.now());
        candleLoadedCount.set(key, want);
        storeCandles(key, candles);
        candleRetryAt.delete(key);
        snapshot = { ...snapshot, tick: snapshot.tick + 1 };
        emit();
        return candles.slice(-count);
      }
      const url = new URL(API + '/candles');
      url.searchParams.set('symbol', sym);
      url.searchParams.set('timeframe', tf);
      url.searchParams.set('count', String(want));
      const response = await fetch(url.toString(), { headers: { Accept: 'application/json' }, cache: 'default' });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error || `Chart data returned HTTP ${response.status}`);
      const rows = Array.isArray(body) ? body : body.candles;
      if (!Array.isArray(rows)) throw new Error('The chart provider returned an invalid response.');
      const candles = cleanCandles(rows.map((row: any) => ({
        t: Number(row.t ?? row.time), o: Number(row.o ?? row.open), h: Number(row.h ?? row.high),
        l: Number(row.l ?? row.low), c: Number(row.c ?? row.close), v: Number(row.v ?? row.volume ?? 0),
      })).filter((c: Candle) => Number.isFinite(c.t) && c.t > 0 && [c.o, c.h, c.l, c.c].every(v => Number.isFinite(v) && v > 0))
        .sort((a: Candle, b: Candle) => a.t - b.t), tf);
      if (!candles.length) throw new Error('No historical candles are available for this market and timeframe.');
      candleCache.set(key, candles.slice(-400));
      candleFetchedAt.set(key, Date.now());
      candleLoadedCount.set(key, want);
      storeCandles(key, candles);
      candleRetryAt.delete(key);
      snapshot = { ...snapshot, tick: snapshot.tick + 1 };
      emit();
      return candles.slice(-count);
    } catch (error) {
      candleRetryAt.set(key, Date.now() + 30000);
      throw error;
    }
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

/**
 * 'ready' once real history for this market and timeframe is in the cache.
 * Re-renders when it arrives, even if the quote itself has not ticked.
 * Call it after getCandles/getSeries so device-stored candles count as ready.
 */
export function useCandlesState(sym: string, tf: TF, min = 2): 'ready' | 'loading' {
  const key = `${sym}|${tf}`;
  const rows = useSyncExternalStore(market.subscribe, () => candleCache.get(key));
  // BRX candles are generated on demand and intentionally bypass the provider cache.
  if (BY_SYM[sym]?.simulated) return getCandles(sym, tf, min).length > 0 ? 'ready' : 'loading';
  return (rows?.length ?? 0) >= min ? 'ready' : 'loading';
}
export function getSeries(sym: string, range: Range): { t: number; v: number }[] {
  const [tf, count] = RANGE_CFG[range];
  const rows = getCandles(sym, tf, count).map(c => ({ t: c.t, v: c.c }));
  if (rows.length) return rows;
  const quote = snapshot.quotes[sym];
  return quote?.live ? [{ t: quote.ts, v: quote.price }] : [{ t: Date.now(), v: 0 }];
}

/** USD value of one unit of a currency or asset, using the latest accepted market quotes. */
export function toUsd(ccy: string, quotes: Record<string, Quote> = snapshot.quotes): number {
  if (ccy === 'USD') return 1;
  const direct = quotes[`${ccy}/USD`];
  if (direct?.live) return direct.price;
  const inverse = quotes[`USD/${ccy}`];
  if (inverse?.live && inverse.price > 0) return 1 / inverse.price;
  return 0;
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
  if (!Number.isFinite(p) || p <= 0) return '—';
  return p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
