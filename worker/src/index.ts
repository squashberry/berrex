const MARKET_SYMBOLS = {
  "EUR/USD": "EURUSD=X",
  "GBP/USD": "GBPUSD=X",
  "USD/JPY": "JPY=X",
  "AUD/USD": "AUDUSD=X",
  "USD/CAD": "CAD=X",
  "USD/CHF": "CHF=X",
  "NZD/USD": "NZDUSD=X",
  "EUR/GBP": "EURGBP=X",
  "EUR/JPY": "EURJPY=X",
  "GBP/JPY": "GBPJPY=X",
  "XAU/USD": "GC=F",
  "XAG/USD": "SI=F",
  "BTC/USD": "BTC-USD",
  "ETH/USD": "ETH-USD",
  "SOL/USD": "SOL-USD",
  "XRP/USD": "XRP-USD",
  "ADA/USD": "ADA-USD",
  "BNB/USD": "BNB-USD",
  "DOGE/USD": "DOGE-USD",
  "AAPL": "AAPL",
  "AMZN": "AMZN",
  "GOOGL": "GOOGL",
  "MSFT": "MSFT",
  "NVDA": "NVDA",
  "TSLA": "TSLA"
};
const FX_CURRENCIES = "USD,EUR,GBP,JPY,AUD,NZD,CAD,CHF,CNY";
const IMPACTS = "high,medium,low";
const ALLOWED_ORIGIN = "https://squashberry.github.io";

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin || ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
function json(data, status = 200, origin = "", cacheSeconds = 0) {
  const headers = { "Content-Type": "application/json; charset=utf-8", ...cors(origin) };
  if (cacheSeconds > 0) headers["Cache-Control"] = "public, max-age=" + cacheSeconds;
  return new Response(JSON.stringify(data), { status, headers });
}
const responseCache = new Map();
async function cachedFetch(url, ttl = 30) {
  const key = String(url);
  const now = Date.now();
  const hit = responseCache.get(key);
  if (hit && hit.expiresAt > now) {
    return new Response(hit.body, { status: hit.status, headers: hit.headers });
  }

  const request = new Request(key, {
    headers: {
      "Accept": "application/json, application/rss+xml, application/xml, text/xml",
      "User-Agent": "Mozilla/5.0 (compatible; BerreX/2.0; +https://squashberry.github.io/berrex/)"
    }
  });
  const response = await fetch(request);
  if (!response.ok) return response;

  const body = await response.text();
  const headers = {};
  const contentType = response.headers.get("content-type");
  if (contentType) headers["Content-Type"] = contentType;
  headers["Cache-Control"] = "public, max-age=" + ttl;
  const cached = { body, status: response.status, headers, expiresAt: now + ttl * 1000 };
  responseCache.set(key, cached);
  if (responseCache.size > 300) {
    for (const [cacheKey, value] of responseCache) {
      if (value.expiresAt <= now || responseCache.size > 280) responseCache.delete(cacheKey);
      if (responseCache.size <= 280) break;
    }
  }
  return new Response(body, { status: response.status, headers });
}
function number(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function lastNumber(values) {
  if (!Array.isArray(values)) return null;
  for (let i = values.length - 1; i >= 0; i--) {
    const n = number(values[i]);
    if (n !== null && n > 0) return n;
  }
  return null;
}
function yahooUrl(symbol, range, interval) {
  const url = new URL("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(symbol));
  url.searchParams.set("range", range);
  url.searchParams.set("interval", interval);
  url.searchParams.set("includePrePost", "false");
  return url.toString();
}
async function yahooChart(symbol, range, interval) {
  const response = await cachedFetch(yahooUrl(symbol, range, interval), 30);
  if (!response.ok) throw new Error("Yahoo Finance returned HTTP " + response.status + " for " + symbol);
  const body = await response.json();
  const result = body && body.chart && body.chart.result && body.chart.result[0];
  if (!result) {
    const message = body && body.chart && body.chart.error && body.chart.error.description;
    throw new Error(message || "No Yahoo Finance data for " + symbol);
  }
  return result;
}
async function mapLimit(items, limit, fn) {
  const output = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      try { output[index] = await fn(items[index]); }
      catch (error) { output[index] = { error: error instanceof Error ? error.message : String(error) }; }
    }
  });
  await Promise.all(workers);
  return output;
}
function quoteFromChart(sym, result) {
  const meta = result.meta || {};
  const quote = result.indicators && result.indicators.quote && result.indicators.quote[0] || {};
  const price = number(meta.regularMarketPrice) || lastNumber(quote.close);
  if (!price || price <= 0) throw new Error("No current price in provider response for " + sym);
  const previous = number(meta.chartPreviousClose) || number(meta.previousClose) || price;
  const open = number(meta.regularMarketOpen) || previous;
  const timestamps = result.timestamp || [];
  const closes = Array.isArray(quote.close) ? quote.close : [];
  const lastIndex = closes.findLastIndex ? closes.findLastIndex(v => number(v) !== null) : closes.length - 1;
  const ts = number(timestamps[lastIndex]) ? Number(timestamps[lastIndex]) * 1000 : (number(meta.regularMarketTime) || Date.now() / 1000) * 1000;
  const dayStart = Date.now() - 24 * 60 * 60 * 1000;
  const dayBars = timestamps.map((time, i) => ({ time: Number(time) * 1000, high: number(quote.high && quote.high[i]), low: number(quote.low && quote.low[i]) }))
    .filter(x => x.time >= dayStart);
  const highs = dayBars.map(x => x.high).filter(x => x !== null);
  const lows = dayBars.map(x => x.low).filter(x => x !== null);
  const high24 = number(meta.regularMarketDayHigh) || (highs.length ? Math.max(...highs) : price);
  const low24 = number(meta.regularMarketDayLow) || (lows.length ? Math.min(...lows) : price);
  const spark = closes.map(number).filter(v => v !== null && v > 0).slice(-48);
  const bid = number(meta.bid) || price;
  const ask = number(meta.ask) || price;
  return {
    sym, price, bid, ask, open24: open,
    change: (price / previous - 1) * 100,
    high24, low24, spark, ts,
    source: "Yahoo Finance", providerSymbol: meta.symbol || ""
  };
}
async function quotesHandler(origin) {
  const entries = Object.entries(MARKET_SYMBOLS);
  const rows = await mapLimit(entries, 5, async ([sym, ticker]) => {
    try {
      const result = await yahooChart(ticker, "5d", "5m");
      return { quote: quoteFromChart(sym, result) };
    } catch (error) {
      return { sym, error: error instanceof Error ? error.message : String(error) };
    }
  });
  const quotes = rows.filter(row => row && row.quote).map(row => row.quote);
  const failures = rows.filter(row => row && row.error).map(row => ({ message: row.error, symbol: row.sym }));
  if (!quotes.length) return json({ error: "Live market provider is unavailable", failures }, 502, origin);
  return json({ source: "Yahoo Finance", asOf: Date.now(), quotes, failures }, 200, origin, 15);
}
function aggregateCandles(rows, bucketMs) {
  const out = [];
  for (const row of rows) {
    const bucket = Math.floor(row.time / bucketMs) * bucketMs;
    let current = out[out.length - 1];
    if (!current || current.time !== bucket) {
      out.push({ time: bucket, open: row.open, high: row.high, low: row.low, close: row.close, volume: row.volume || 0 });
    } else {
      current.high = Math.max(current.high, row.high);
      current.low = Math.min(current.low, row.low);
      current.close = row.close;
      current.volume += row.volume || 0;
    }
  }
  return out;
}
async function candlesHandler(url, origin) {
  const requested = url.searchParams.get("symbol") || "EUR/USD";
  const ticker = MARKET_SYMBOLS[requested] || requested;
  if (!/^[A-Za-z0-9^=._-]{1,24}$/.test(ticker)) return json({ error: "Invalid symbol" }, 400, origin);
  const timeframe = url.searchParams.get("timeframe") || "1h";
  const count = Math.max(20, Math.min(400, Number(url.searchParams.get("count")) || 120));
  const configs = {
    "1m": ["7d", "1m"], "5m": ["60d", "5m"], "15m": ["60d", "15m"],
    "1h": ["730d", "1h"], "4h": ["730d", "1h"], "1d": ["10y", "1d"]
  };
  const config = configs[timeframe];
  if (!config) return json({ error: "Unsupported timeframe" }, 400, origin);
  const result = await yahooChart(ticker, config[0], config[1]);
  const q = result.indicators && result.indicators.quote && result.indicators.quote[0] || {};
  const timestamps = result.timestamp || [];
  const rows = timestamps.map((time, i) => ({
    time: Number(time) * 1000,
    open: number(q.open && q.open[i]),
    high: number(q.high && q.high[i]),
    low: number(q.low && q.low[i]),
    close: number(q.close && q.close[i]),
    volume: number(q.volume && q.volume[i]) || 0
  })).filter(x => x.time > 0 && x.open > 0 && x.high > 0 && x.low > 0 && x.close > 0);
  const grouped = timeframe === "4h" ? aggregateCandles(rows, 4 * 60 * 60 * 1000) : rows;
  const candles = grouped.slice(-count);
  if (!candles.length) return json({ error: "No historical candles returned for " + requested }, 404, origin);
  return json({ source: "Yahoo Finance", symbol: requested, timeframe, asOf: Date.now(), candles }, 200, origin, 60);
}
function xmlDecode(input) {
  return String(input || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/\s+/g, " ").trim();
}
function rssField(block, tag) {
  const pattern = new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + tag + ">", "i");
  const match = block.match(pattern);
  return match ? xmlDecode(match[1]) : "";
}
async function newsHandler(origin) {
  const response = await cachedFetch("https://www.forexlive.com/feed/news", 120);
  if (!response.ok) return json({ error: "ForexLive RSS returned HTTP " + response.status }, 502, origin);
  const xml = await response.text();
  const items = Array.from(xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)).map((match, index) => {
    const block = match[1];
    const title = rssField(block, "title");
    const description = rssField(block, "description");
    const link = rssField(block, "link") || rssField(block, "guid");
    const publishedDate = rssField(block, "pubDate");
    const publishedAt = Date.parse(publishedDate);
    const author = rssField(block, "author") || rssField(block, "dc:creator") || "ForexLive";
    const category = rssField(block, "category");
    const combined = (title + " " + description).toUpperCase();
    const currency = ["USD", "EUR", "GBP", "JPY", "AUD", "NZD", "CAD", "CHF", "CNY"]
      .filter(code => new RegExp("\\b" + code + "\\b").test(combined)).join(",") || "FX";
    return {
      id: rssField(block, "guid") || link || "forexlive-" + index,
      title, text: description, url: link, source: author,
      publishedAt: Number.isFinite(publishedAt) ? publishedAt : Date.now(),
      currency, category, impact: /high/i.test(category) ? "High" : "Medium"
    };
  }).filter(item => item.title && /^https?:\/\//i.test(item.url)).sort((a, b) => b.publishedAt - a.publishedAt).slice(0, 40);
  return json({ source: "ForexLive", asOf: Date.now(), items }, 200, origin, 120);
}
async function calendarHandler(origin) {
  const url = new URL("https://showmytrades.com/api/public/calendar/v1");
  url.searchParams.set("currency", FX_CURRENCIES);
  url.searchParams.set("impact", IMPACTS);
  url.searchParams.set("days", "14");
  const response = await cachedFetch(url.toString(), 900);
  if (!response.ok) return json({ error: "ShowMyTrades calendar returned HTTP " + response.status }, 502, origin);
  const body = await response.json();
  const events = Array.isArray(body.events) ? body.events : [];
  return json({
    source: "ShowMyTrades",
    asOf: Number(body.server_time) * 1000 || Date.now(),
    events: events.map(event => ({
      id: String(event.id || event.ts),
      title: String(event.title || "Economic event"),
      currency: String(event.currency || ""),
      impact: String(event.impact || "medium").toLowerCase(),
      ts: Number(event.ts) * 1000,
      time: event.time,
      forecast: event.forecast || "",
      previous: event.previous || "",
      actual: event.actual || "",
      status: event.status || "scheduled"
    })).filter(event => event.title && Number.isFinite(event.ts) && event.ts > 0)
  }, 200, origin, 900);
}
export default {
  async fetch(request) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, origin);
    try {
      if (url.pathname === "/" || url.pathname === "/health") return json({ ok: true, service: "berrex-data", provider: "Yahoo Finance", news: "ForexLive", calendar: "ShowMyTrades" }, 200, origin, 30);
      if (url.pathname === "/quotes") return await quotesHandler(origin);
      if (url.pathname === "/candles") return await candlesHandler(url, origin);
      if (url.pathname === "/news") return await newsHandler(origin);
      if (url.pathname === "/calendar") return await calendarHandler(origin);
      return json({ error: "Not found" }, 404, origin);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "Unexpected market data error" }, 502, origin);
    }
  }
};
