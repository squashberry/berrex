import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const api = (process.env.MARKET_API_URL || 'https://berrex-data.squashberrypay.workers.dev').replace(/\/$/, '');
const snapshotPath = resolve(root, process.env.MARKET_SNAPSHOT_FILE || 'market-data-branch/quotes.json');
const workerSource = await readFile(resolve(root, 'worker/src/index.ts'), 'utf8');
const match = workerSource.match(/const MARKET_SYMBOLS = (\{[\s\S]*?\n\});/);
if (!match) throw new Error('Could not find MARKET_SYMBOLS in worker/src/index.ts');

const symbols = Object.keys(JSON.parse(match[1].replace(/,\s*([}\]])/g, '$1')));
const previous = await readFile(snapshotPath, 'utf8').then(JSON.parse).catch(() => ({ quotes: [] }));
const previousQuotes = new Map((Array.isArray(previous.quotes) ? previous.quotes : []).map(q => [q.sym, q]));
const freshQuotes = new Map();
const failures = [];
const batchSize = 40;
const BRX_DAY = 24 * 60 * 60 * 1000;
const BRX_LAUNCH = Date.UTC(2026, 11, 12);
const BRX_TICK_MS = 60 * 1000;

function brxNoise(seed) {
  let x = Math.trunc(seed) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967295;
}

function brxPriceAt(timestamp) {
  const days = (timestamp - BRX_LAUNCH) / BRX_DAY;
  const intraday = (timestamp % BRX_DAY) / BRX_DAY;
  const cycle =
    0.055 * Math.sin((2 * Math.PI * days) / 10.5) +
    0.022 * Math.sin((2 * Math.PI * days) / 2.7) +
    0.012 * Math.sin((2 * Math.PI * days) / 0.8) +
    0.006 * (Math.sin(2 * Math.PI * intraday - 1.4) - Math.sin(-1.4));
  const noise = (
    brxNoise(Math.floor(timestamp / BRX_TICK_MS)) -
    brxNoise(Math.floor(BRX_LAUNCH / BRX_TICK_MS))
  ) * 0.003;
  return Math.max(0.5, Math.exp(cycle + noise));
}

function makeBrxQuote(timestamp) {
  const ts = Math.floor(timestamp / BRX_TICK_MS) * BRX_TICK_MS;
  const price = brxPriceAt(ts);
  const windowStart = Math.max(BRX_LAUNCH, ts - BRX_DAY);
  const open24 = brxPriceAt(windowStart);
  const samples = Array.from({ length: 97 }, (_, index) => brxPriceAt(windowStart + (ts - windowStart) * index / 96));
  const spread = price * 0.0008;
  return {
    sym: 'BRX/USD',
    price,
    bid: price - spread / 2,
    ask: price + spread / 2,
    open24,
    change: (price / open24 - 1) * 100,
    high24: Math.max(...samples),
    low24: Math.min(...samples),
    spark: Array.from({ length: 60 }, (_, index) => brxPriceAt(windowStart + (ts - windowStart) * index / 59)),
    ts,
  };
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

for (let offset = 0; offset < symbols.length; offset += batchSize) {
  const batch = symbols.slice(offset, offset + batchSize);
  const url = new URL(api + '/quotes');
  url.searchParams.set('symbols', batch.join(','));

  let body = null;
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(75000),
        cache: 'no-store',
      });
      const parsed = await response.json();
      if (!response.ok) throw new Error(parsed?.error || `Worker returned HTTP ${response.status}`);
      if (!Array.isArray(parsed?.quotes)) throw new Error('Worker returned an invalid quote batch');
      body = parsed;
      break;
    } catch (error) {
      lastError = error;
      if (attempt === 0) await pause(1500);
    }
  }

  if (!body) {
    for (const sym of batch) failures.push({ symbol: sym, message: lastError instanceof Error ? lastError.message : String(lastError) });
    console.error(`Batch ${Math.floor(offset / batchSize) + 1} failed: ${String(lastError)}`);
    continue;
  }

  for (const quote of body.quotes) {
    if (quote?.sym && Number.isFinite(Number(quote.price)) && Number(quote.price) > 0) freshQuotes.set(quote.sym, quote);
  }
  for (const failure of body.failures || []) failures.push(failure);
  console.log(`Batch ${Math.floor(offset / batchSize) + 1}: ${body.quotes.length}/${batch.length} quotes`);
  if (offset + batchSize < symbols.length) await pause(250);
}

if (freshQuotes.size < Math.ceil(symbols.length * 0.6)) {
  throw new Error(`Only ${freshQuotes.size}/${symbols.length} instruments refreshed; keeping the previous shared snapshot.`);
}

const now = Date.now();
freshQuotes.set('BRX/USD', makeBrxQuote(now));

const quotes = symbols
  .map(sym => freshQuotes.get(sym) || previousQuotes.get(sym))
  .filter(Boolean);
quotes.push(freshQuotes.get('BRX/USD'));
const snapshot = {
  source: 'Yahoo Finance',
  asOf: now,
  updatedAt: now,
  requested: symbols.length + 1,
  returned: quotes.length,
  refreshed: freshQuotes.size,
  quotes,
  failures,
};

await mkdir(dirname(snapshotPath), { recursive: true });
await writeFile(snapshotPath, JSON.stringify(snapshot));
console.log(`Published snapshot: ${freshQuotes.size}/${symbols.length} refreshed, ${quotes.length} available, ${failures.length} provider failures.`);
