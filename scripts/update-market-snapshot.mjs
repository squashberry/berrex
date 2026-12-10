import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const api = (process.env.MARKET_API_URL || 'https://berrex-data.squashberrypay.workers.dev').replace(/\/$/, '');
const snapshotPath = resolve(root, process.env.MARKET_SNAPSHOT_FILE || 'market-data-branch/quotes.json');
const workerSource = await readFile(resolve(root, 'worker/src/index.ts'), 'utf8');
const match = workerSource.match(/const MARKET_SYMBOLS = (\{[\s\S]*?\n\});/);
if (!match) throw new Error('Could not find MARKET_SYMBOLS in worker/src/index.ts');

const symbols = Object.keys(JSON.parse(match[1].replace(/,\\s*([}\\]])/g, '$1')));
const previous = await readFile(snapshotPath, 'utf8').then(JSON.parse).catch(() => ({ quotes: [] }));
const previousQuotes = new Map((Array.isArray(previous.quotes) ? previous.quotes : []).map(q => [q.sym, q]));
const freshQuotes = new Map();
const failures = [];
const batchSize = 40;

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

const quotes = symbols
  .map(sym => freshQuotes.get(sym) || previousQuotes.get(sym))
  .filter(Boolean);

const now = Date.now();
const snapshot = {
  source: 'Yahoo Finance',
  asOf: now,
  updatedAt: now,
  requested: symbols.length,
  returned: quotes.length,
  refreshed: freshQuotes.size,
  quotes,
  failures,
};

await mkdir(dirname(snapshotPath), { recursive: true });
await writeFile(snapshotPath, JSON.stringify(snapshot));
console.log(`Published snapshot: ${freshQuotes.size}/${symbols.length} refreshed, ${quotes.length} available, ${failures.length} provider failures.`);
