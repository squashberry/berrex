import type { MarketPair } from '../types';

const MARKET_API_URL = (import.meta.env.VITE_MARKET_API_URL as string | undefined)?.replace(/\/$/, '');
const AI_ENDPOINT = (import.meta.env.VITE_AI_ENDPOINT as string | undefined) || (MARKET_API_URL ? MARKET_API_URL + '/ai' : undefined);

export async function requestAiInsight(pair: MarketPair): Promise<string> {
  if (!AI_ENDPOINT || AI_ENDPOINT === '/ai') {
    return `${pair.symbol} is currently showing a ${pair.bias} short-term structure. RSI, MACD and price action should be evaluated together with upcoming macro events before making a trading decision. This preview is informational and not financial advice.`;
  }

  const response = await fetch(AI_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      task: 'pair-insight',
      symbol: pair.symbol,
      price: pair.price,
      bid: pair.bid,
      ask: pair.ask,
      change24h: pair.change24h,
      bias: pair.bias,
      recentPrices: pair.sparkline.slice(-20),
      timestamp: pair.timestamp,
    }),
  });

  const body = await response.json().catch(() => ({})) as { text?: string; error?: string; detail?: string };
  if (!response.ok) {
    const reason = [body.error, body.detail].filter(Boolean).join(': ') || `HTTP ${response.status}`;
    throw new Error(`BerreX AI (${response.status}): ${reason}`);
  }
  if (!body.text) throw new Error('AI returned an empty analysis');
  return body.text;
}
