import type { Candle, EconomicEvent, MarketPair, NewsItem, Timeframe } from '../types';

const FMP_BASE = 'https://financialmodelingprep.com/stable';
const FMP_KEY = import.meta.env.VITE_FMP_API_KEY as string | undefined;
const TWELVE_KEY = import.meta.env.VITE_TWELVEDATA_API_KEY as string | undefined;
const MARKET_API_URL = (import.meta.env.VITE_MARKET_API_URL as string | undefined)?.replace(/\/$/, '');
const livePriceHistory = new Map<string, number[]>();

function quoteFromBiQuote(tick: any, fallback: MarketPair): MarketPair {
  const price = Number(tick.mid ?? ((Number(tick.bid) + Number(tick.ask)) / 2));
  const bid = Number(tick.bid);
  const ask = Number(tick.ask);
  const timestamp = tick.timestamp ? new Date(tick.timestamp).getTime() / 1000 : 0;
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(timestamp) || timestamp <= 0) {
    throw new Error("BiQuote returned an invalid quote for " + fallback.symbol);
  }
  const stale = Boolean(tick.stale) || Number(tick.quoteAgeSeconds ?? 0) > 300;
  const change = Number(tick.dayDiffPercent ?? 0);
  const sparkline = [...fallback.sparkline.slice(-47), price];
  return {
    ...fallback,
    price,
    bid: Number.isFinite(bid) ? bid : price,
    ask: Number.isFinite(ask) ? ask : price,
    change24h: Number.isFinite(change) ? change : 0,
    bias: change > 0.08 ? "bullish" : change < -0.08 ? "bearish" : "neutral",
    sparkline,
    dayHigh: Number.isFinite(Number(tick.high)) ? Number(tick.high) : undefined,
    dayLow: Number.isFinite(Number(tick.low)) ? Number(tick.low) : undefined,
    timestamp,
    marketState: String(tick.marketState ?? "unknown").toLowerCase() === "open" && !stale ? "open" : "closed",
    stale,
    quoteAgeSeconds: Number(tick.quoteAgeSeconds ?? Math.max(0, Date.now() / 1000 - timestamp)),
    source: String(tick.source ?? "BiQuote"),
  };
}

export async function fetchLiveMarkets(fallback: MarketPair[]): Promise<MarketPair[]> {
  const results = await Promise.all(fallback.map(async (pair) => {
    try {
    const symbol = pair.symbol.replace("/", "").toUpperCase();
    const response = await fetch("https://biquote.io/api/" + encodeURIComponent(symbol), {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const tick = await response.json() as Record<string, any>;
    if (!response.ok) {
      throw new Error(String(tick.message ?? tick.title ?? "Live quote unavailable for " + pair.symbol) + " (" + response.status + ")");
    }

    // Seed technical analysis with actual hourly closes once per browser session.
    let history = livePriceHistory.get(symbol);
    if (!history) {
      try {
        history = (await fetchCandleSeries(symbol, "1h")).map((candle) => candle.close).filter((value) => Number.isFinite(value));
      } catch {
        history = [];
      }
    }
    const livePair = quoteFromBiQuote(tick, { ...pair, sparkline: history });
    livePriceHistory.set(symbol, [...history.slice(-47), livePair.price]);
    return livePair;
    } catch (error) {
      console.warn("Live quote unavailable for " + pair.symbol, error);
      return null;
    }
  }));
  const available = results.filter((pair): pair is MarketPair => pair !== null);
  if (!available.length) throw new Error("The market provider returned no live quotes.");
  return available;
}

export async function fetchLiveNews(): Promise<NewsItem[]> {
  const feedUrl = 'https://proxy.cors.dev/https://www.forexlive.com/feed/news';
  const response = await fetch(feedUrl, { headers: { Accept: 'application/rss+xml, application/xml, text/xml' } });
  if (!response.ok) throw new Error('ForexLive RSS request failed: ' + response.status);
  const xml = await response.text();
  const document = new DOMParser().parseFromString(xml, 'text/xml');
  if (document.querySelector('parsererror')) throw new Error('ForexLive returned invalid RSS');
  return Array.from(document.querySelectorAll('item')).map((item) => {
    const title = item.querySelector('title')?.textContent?.trim() || 'Market update';
    const url = item.querySelector('link')?.textContent?.trim() || undefined;
    const publishedDate = item.querySelector('pubDate')?.textContent?.trim() || undefined;
    const description = item.querySelector('description')?.textContent || '';
    const text = description.replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim();
    const upper = (title + ' ' + text).toUpperCase();
    const currency = ['USD','EUR','GBP','JPY','AUD','NZD','CAD','CHF','CNY'].filter(code => new RegExp('\\\\b' + code + '\\\\b').test(upper)).join(',') || 'FX';
    return {
      title,
      source: item.querySelector('author')?.textContent?.trim() || 'ForexLive',
      time: publishedDate ? new Date(publishedDate).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Latest',
      impact: 'Medium' as const,
      currency,
      url,
      publishedDate,
      text: text.slice(0, 1200),
    };
  }).filter(item => item.title && item.url).slice(0, 30);
}

export async function fetchEconomicCalendar(): Promise<EconomicEvent[]> {
  const params = new URLSearchParams({
    currency: 'USD,EUR,GBP,JPY,AUD,NZD,CAD,CHF,CNY',
    impact: 'high,medium,low',
    days: '14',
  });
  const response = await fetch('https://showmytrades.com/api/public/calendar/v1?' + params.toString(), {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error('Economic calendar request failed: ' + response.status);
  const payload = await response.json() as { events?: Array<{ ts?: number; time?: string; currency?: string; impact?: string; title?: string; forecast?: string; previous?: string; actual?: string }> };
  if (!Array.isArray(payload.events)) throw new Error('Economic calendar returned an invalid response');
  return payload.events.map((row) => {
    const timestamp = Number(row.ts || (row.time ? Date.parse(row.time) / 1000 : NaN));
    const impact = String(row.impact || '').toLowerCase();
    return {
      event: row.title || 'Economic event',
      country: row.currency || '',
      currency: row.currency || '',
      date: Number.isFinite(timestamp) ? new Date(timestamp * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC' : 'Time pending',
      impact: (impact === 'high' ? 'High' : impact === 'low' ? 'Low' : 'Medium') as EconomicEvent['impact'],
      actual: row.actual || undefined,
      estimate: row.forecast || undefined,
      previous: row.previous || undefined,
      timestamp: Number.isFinite(timestamp) ? timestamp : undefined,
    };
  }).filter(event => event.timestamp && event.timestamp * 1000 >= Date.now() - 6 * 60 * 60 * 1000)
    .sort((left, right) => (left.timestamp || 0) - (right.timestamp || 0));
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