import type { Candle, EconomicEvent, MarketPair, NewsItem, Timeframe } from '../types';
import { aggregateCandles } from '../lib/technical';

const FMP_BASE = 'https://financialmodelingprep.com/stable';
const FMP_KEY = import.meta.env.VITE_FMP_API_KEY as string | undefined;
const TWELVE_KEY = import.meta.env.VITE_TWELVEDATA_API_KEY as string | undefined;
const MARKET_API_URL = (import.meta.env.VITE_MARKET_API_URL as string | undefined)?.replace(/\/$/, '');

function INITIAL_SYMBOLS() {
  return ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'XAUUSD'];
}

function pairFromFmp(row: any, fallback: MarketPair): MarketPair {
  const price = Number(row.price ?? fallback.price);
  const change = Number(row.changePercentage ?? row.change ?? fallback.change24h);
  const bid = Number(row.bid ?? row.bidPrice ?? fallback.bid ?? price);
  const ask = Number(row.ask ?? row.askPrice ?? fallback.ask ?? price);
  const spark = [...fallback.sparkline.slice(1), price];
  return {
    ...fallback,
    price,
    bid: Number.isFinite(bid) ? bid : price,
    ask: Number.isFinite(ask) ? ask : price,
    change24h: Number(change.toFixed(2)),
    bias: change > 0.08 ? 'bullish' : change < -0.08 ? 'bearish' : 'neutral',
    sparkline: spark,
    dayHigh: Number(row.dayHigh ?? fallback.dayHigh ?? price),
    dayLow: Number(row.dayLow ?? fallback.dayLow ?? price),
    timestamp: Number(row.timestamp ?? Date.now() / 1000),
  };
}

export async function fetchLiveMarkets(fallback: MarketPair[]): Promise<MarketPair[]> {
  if (MARKET_API_URL) {
    const response = await fetch(MARKET_API_URL + '/quotes');
    if (!response.ok) throw new Error('BerreX market proxy failed: ' + response.status);
    const rows = await response.json() as any[];
    const bySymbol = new Map(rows.map((row) => [String(row.symbol).toUpperCase(), row]));
    return fallback.map((pair) => pairFromFmp(bySymbol.get(pair.symbol.replace('/', '')) ?? {}, pair));
  }
  if (!FMP_KEY) return fallback;
  const response = await fetch(`${FMP_BASE}/batch-forex-quotes?apikey=${encodeURIComponent(FMP_KEY)}`);
  if (!response.ok) throw new Error(`FMP market request failed: ${response.status}`);
  const rows = await response.json() as any[];
  const bySymbol = new Map(rows.map((row) => [String(row.symbol).toUpperCase(), row]));
  return fallback.map((pair) => pairFromFmp(bySymbol.get(pair.symbol.replace('/', '')) ?? {}, pair));
}

export async function fetchLiveNews(): Promise<NewsItem[]> {
  if (MARKET_API_URL) {
    const response = await fetch(MARKET_API_URL + '/news');
    if (!response.ok) throw new Error('BerreX news proxy failed: ' + response.status);
    return await response.json() as NewsItem[];
  }
  if (!FMP_KEY) return [];
  const response = await fetch(`${FMP_BASE}/news/forex-latest?page=0&limit=20&apikey=${encodeURIComponent(FMP_KEY)}`);
  if (!response.ok) throw new Error(`FMP news request failed: ${response.status}`);
  const rows = await response.json() as any[];
  return rows.map((row) => ({
    title: row.title ?? 'Untitled market article',
    source: row.publisher ?? row.site ?? 'Market source',
    time: row.publishedDate ? new Date(row.publishedDate).toLocaleString([], { hour: '2-digit', minute: '2-digit' }) : 'Latest',
    impact: 'Medium' as const,
    currency: String(row.symbol ?? 'FX').replace('/', ''),
    url: row.url,
    publishedDate: row.publishedDate,
    text: row.text ?? row.content ?? '',
  }));
}

export async function fetchEconomicCalendar(): Promise<EconomicEvent[]> {
  if (MARKET_API_URL) {
    const response = await fetch(MARKET_API_URL + '/calendar');
    if (!response.ok) throw new Error('BerreX calendar proxy failed: ' + response.status);
    return await response.json() as EconomicEvent[];
  }
  if (!FMP_KEY) return [];
  const from = new Date();
  const to = new Date(Date.now() + 7 * 86400000);
  const iso = (value: Date) => value.toISOString().slice(0, 10);
  const response = await fetch(`${FMP_BASE}/economic-calendar?from=${iso(from)}&to=${iso(to)}&apikey=${encodeURIComponent(FMP_KEY)}`);
  if (!response.ok) throw new Error(`FMP calendar request failed: \${response.status}`);
  const rows = await response.json() as any[];
  return rows.slice(0, 30).map((row) => ({
    event: row.event ?? row.name ?? 'Economic event', country: row.country ?? '', currency: row.currency ?? '',
    date: row.date ? new Date(row.date).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Upcoming',
    impact: (String(row.impact ?? 'Medium').toLowerCase().includes('high') ? 'High' : String(row.impact ?? '').toLowerCase().includes('low') ? 'Low' : 'Medium') as EconomicEvent['impact'],
    actual: row.actual, estimate: row.estimate, previous: row.previous,
    timestamp: row.date ? new Date(row.date).getTime() : undefined,
  }));
}

export async function fetchCandleSeries(symbol: string, timeframe: Timeframe): Promise<Candle[]> {
  const normalized = symbol.replace("/", "").toUpperCase();

  // Prefer a configured BerreX proxy, but never substitute generated preview candles.
  if (MARKET_API_URL) {
    try {
      const response = await fetch(MARKET_API_URL + "/candles?symbol=" + encodeURIComponent(normalized) + "&timeframe=" + encodeURIComponent(timeframe));
      if (response.ok) {
        const rows = await response.json() as Candle[];
        if (Array.isArray(rows) && rows.length) {
          const valid = rows.map((row) => ({
            time: Number(row.time), open: Number(row.open), high: Number(row.high),
            low: Number(row.low), close: Number(row.close),
          })).filter((row) => [row.time, row.open, row.high, row.low, row.close].every(Number.isFinite));
          if (valid.length) return valid.sort((left, right) => left.time - right.time).slice(-160);
        }
      }
    } catch (error) {
      console.warn("BerreX market proxy unavailable; trying the public OHLC feed.", error);
    }
  }

  const intervalMap: Record<Timeframe, string> = {
    "1m": "1m", "5m": "5m", "15m": "15m",
    "1h": "1h", "4h": "4h", "1D": "1d",
  };
  const endpoint = "https://biquote.io/api/" + encodeURIComponent(normalized) +
    "/ohlc?interval=" + intervalMap[timeframe] + "&limit=160";
  const response = await fetch(endpoint, { headers: { Accept: "application/json" } });
  const body = await response.json() as {
    bars?: Array<{ openTime?: string; open?: number; high?: number; low?: number; close?: number }>;
    message?: string;
    error?: string;
  };
  if (!response.ok) {
    throw new Error(body.message || body.error || "Historical market data request failed (" + response.status + ")");
  }

  const candles = (body.bars ?? []).map((row) => ({
    time: new Date(String(row.openTime ?? "")).getTime(),
    open: Number(row.open), high: Number(row.high), low: Number(row.low), close: Number(row.close),
  })).filter((row) => [row.time, row.open, row.high, row.low, row.close].every(Number.isFinite));

  if (!candles.length) {
    throw new Error(body.message || "The market-data provider returned no candles for " + normalized + ".");
  }

  // BiQuote returns newest-first; charts and indicators expect oldest-first.
  return candles.sort((left, right) => left.time - right.time).slice(-160);
}

export async function fetchTwelveSeries(symbol: string): Promise<number[]> {
  if (MARKET_API_URL) {
    const response = await fetch(MARKET_API_URL + '/candles?symbol=' + encodeURIComponent(symbol.replace('/', '')) + '&timeframe=1h');
    if (!response.ok) throw new Error('BerreX candle proxy failed: ' + response.status);
    const candles = await response.json() as Array<{ close?: number }>;
    return candles.map((candle) => Number(candle.close)).filter(Number.isFinite).slice(-48);
  }
  if (!TWELVE_KEY) return [];
  const response = await fetch(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=1h&outputsize=48&apikey=${encodeURIComponent(TWELVE_KEY)}`);
  if (!response.ok) throw new Error(`Twelve Data request failed: ${response.status}`);
  const body = await response.json() as { values?: Array<{ close: string }> };
  return (body.values ?? []).map((item) => Number(item.close)).reverse();
}

export async function convertCurrency(amount: number, symbol: string): Promise<number> {
  if (MARKET_API_URL) {
    const response = await fetch(MARKET_API_URL + '/convert?symbol=' + encodeURIComponent(symbol) + '&amount=' + encodeURIComponent(amount));
    if (!response.ok) throw new Error('BerreX conversion proxy failed: ' + response.status);
    const body = await response.json() as { amount?: number; rate?: number };
    return Number(body.amount ?? amount * Number(body.rate ?? 1));
  }
  if (!TWELVE_KEY) return amount;
  const response = await fetch(`https://api.twelvedata.com/currency_conversion?symbol=${encodeURIComponent(symbol)}&amount=${encodeURIComponent(amount)}&apikey=${encodeURIComponent(TWELVE_KEY)}`);
  if (!response.ok) throw new Error(`Conversion request failed: ${response.status}`);
  const body = await response.json() as { amount?: number; rate?: number };
  return Number(body.amount ?? amount * Number(body.rate ?? 1));
}

export function simulatedTick(markets: MarketPair[]): MarketPair[] {
  return markets.map((pair) => {
    const volatility = pair.symbol === 'XAU/USD' ? 0.0007 : pair.symbol === 'USD/JPY' ? 0.00025 : 0.00022;
    const drift = (Math.random() - 0.47) * volatility;
    const nextPrice = pair.price * (1 + drift);
    const spread = Math.abs((pair.ask ?? pair.price) - (pair.bid ?? pair.price));
    const nextChange = pair.change24h + drift * 100 * 0.7;
    return {
      ...pair,
      price: nextPrice,
      bid: nextPrice - spread / 2,
      ask: nextPrice + spread / 2,
      change24h: Number(nextChange.toFixed(2)),
      sparkline: [...pair.sparkline.slice(1), nextPrice],
    };
  });
}

export function connectMarketWebSocket(onMessage: (payload: unknown) => void) {
  const url = import.meta.env.VITE_MARKET_WS_URL;
  if (!url) return () => undefined;
  const ws = new WebSocket(url);
  ws.addEventListener('message', (event) => {
    try { onMessage(JSON.parse(event.data)); } catch { /* provider message ignored */ }
  });
  return () => ws.close();
}