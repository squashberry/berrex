import { BY_SYM } from './instruments';
import { getCandles, loadCandles, market, useMarket, type TF } from './market';
import { analyse } from './ta';
import { createStore } from '../store/create';
import { getInstallationId } from './plans';

const AI_ENDPOINT = 'https://berrex-ai.squashberrypay.workers.dev/ai';

export type AiTF = Extract<TF, '15m' | '1h' | '4h' | '1d'>;
export const AI_TFS: { id: AiTF; label: string }[] = [
  { id: '15m', label: '15m' }, { id: '1h', label: '1H' }, { id: '4h', label: '4H' }, { id: '1d', label: '1D' },
];

export type AnalysisRequest = {
  sym: string;
  tf: AiTF;
  price: number;
  candles: { t: number; o: number; h: number; l: number; c: number; v: number }[];
  signal?: AbortSignal;
};
export type Bias = 'bullish' | 'bearish' | 'neutral';
export type Action = 'buy' | 'sell' | 'wait';
export type AnalysisResult = {
  source: 'placeholder' | 'model';
  sym: string; tf: AiTF; at: number;
  action: Action;
  bias: Bias;
  strength: number;
  headline: string;
  summary: string;
  validUntil: number;
  window: string;
  rr: number;
  levels: { entry: number; stopLoss: number; takeProfit: number; takeProfit2?: number; support: number; resistance: number };
  mtf?: { tf: AiTF; bias: Bias }[];
  scenarios: { bull: string; bear: string };
  reasons: string[];
  factors: { label: string; detail: string; tone: 'up' | 'down' | 'flat' }[];
  risks: string[];
};

const VALID_MIN: Record<AiTF, number> = { '15m': 5, '1h': 15, '4h': 30, '1d': 60 };
const WINDOW: Record<AiTF, string> = { '15m': '5–15 min', '1h': '30–90 min', '4h': '2–8 hours', '1d': '1–3 days' };

function finitePositive(value: unknown): number | null {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}
function biasFromScore(score: number): Bias {
  return score > 0.15 ? 'bullish' : score < -0.15 ? 'bearish' : 'neutral';
}

/**
 * DAILY LIMIT SEAM. UI only: BerreX does not count analyses itself.
 * Return `blocked: true` when the user has used up today's analyses and the
 * "daily limit" popup shows. `resetAt` is a ms timestamp (default: next UTC
 * midnight). You can also reject requestAnalysis() with
 * `Object.assign(new Error('limit'), { code: 'daily_limit', info })` and the
 * page shows the same popup. Build with VITE_AI_LIMIT_PREVIEW=1 to see it now.
 */
export type DailyLimit = { blocked: boolean; used: number; limit: number; resetAt: number };
/** The worker resets the daily cap at midnight UTC. */
export function nextUtcMidnight() { const d = new Date(); d.setUTCHours(24, 0, 0, 0); return d.getTime(); }
export function nextLocalMidnight() { const d = new Date(); d.setHours(24, 0, 0, 0); return d.getTime(); }
export function checkDailyLimit(): DailyLimit {
  const preview = (import.meta.env as unknown as Record<string, string | undefined>).VITE_AI_LIMIT_PREVIEW === '1';
  return { blocked: preview, used: 3, limit: 3, resetAt: nextUtcMidnight() };
}

export async function requestAnalysis(req: AnalysisRequest): Promise<AnalysisResult> {
  if (req.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const quote = market.get().quotes[req.sym];
  if (!quote?.live || quote.price <= 0) throw new Error('Live market data is not available for this instrument yet.');

  const candles = await loadCandles(req.sym, req.tf, 120);
  if (req.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  if (candles.length < 20) throw new Error('Not enough real candle history is available to analyse this timeframe.');

  const technical = analyse(req.sym, candles);
  const response = await fetch(AI_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    signal: req.signal,
    body: JSON.stringify({
      task: 'trade-analysis',
      installationId: getInstallationId(),
      symbol: req.sym,
      timeframe: req.tf,
      price: quote.price,
      bid: quote.bid,
      ask: quote.ask,
      change24h: quote.change,
      bias: technical.signal,
      recentPrices: candles.slice(-20).map(c => c.c),
      timestamp: quote.ts,
    }),
  });
  let body: any;
  try { body = await response.json(); }
  catch { throw new Error('Cloudflare AI returned an unreadable response.'); }
  if (response.status === 429 || body?.error === 'DAILY_LIMIT_REACHED') {
    // The worker's daily cap: show the limit popup instead of a failure toast.
    const q = body?.quota ?? {};
    const limit = Number(q.limit) > 0 ? Number(q.limit) : 5;
    const raw = q.resetAt ?? q.reset_at ?? q.resetsAt ?? q.reset;
    const parsed = typeof raw === 'number' ? (raw < 1e12 ? raw * 1000 : raw) : Date.parse(String(raw ?? ''));
    const info: DailyLimit = { blocked: true, used: Number(q.used) > 0 ? Number(q.used) : limit, limit, resetAt: Number.isFinite(parsed) && parsed > Date.now() ? parsed : nextUtcMidnight() };
    throw Object.assign(new Error(body?.message || 'Daily AI limit reached.'), { code: 'daily_limit', info });
  }
  if (!response.ok) throw new Error(body?.message || body?.error || body?.detail || `Cloudflare AI returned HTTP ${response.status}`);

  const trade = body?.trade;
  if (!trade || !['BUY', 'SELL'].includes(String(trade.side).toUpperCase()) ||
      !['TRADE_NOW', 'WAIT'].includes(String(trade.action).toUpperCase())) {
    throw new Error('Cloudflare AI did not return a valid trade decision.');
  }
  const action: Action = String(trade.action).toUpperCase() === 'WAIT'
    ? 'wait' : String(trade.side).toUpperCase() === 'BUY' ? 'buy' : 'sell';
  const side = String(trade.side).toUpperCase();
  const instrument = BY_SYM[req.sym];
  const current = quote.price;
  const entry = finitePositive(trade.entry) ?? current;
  const stopLoss = finitePositive(trade.stopLoss) ?? current;
  const takeProfit = finitePositive(trade.takeProfit) ?? current;
  if (action !== 'wait') {
    const validBuy = side === 'BUY' && stopLoss < entry && entry < takeProfit;
    const validSell = side === 'SELL' && takeProfit < entry && entry < stopLoss;
    if (!validBuy && !validSell) throw new Error('Cloudflare AI returned invalid entry, stop-loss or take-profit levels. Please run the analysis again.');
  }

  const recent = candles.slice(-40);
  const support = Math.min(...recent.map(c => c.l));
  const resistance = Math.max(...recent.map(c => c.h));
  const risk = Math.abs(entry - stopLoss);
  const reward = Math.abs(takeProfit - entry);
  const rr = risk > 0 ? Number((reward / risk).toFixed(2)) : 0;
  const confidence = Math.max(0, Math.min(100, Number(trade.confidence) || 0));
  const at = Date.now();
  const round = (value: number) => Number(value.toFixed(instrument.digits));
  const bias: Bias = action === 'wait' ? biasFromScore(technical.score) : action === 'buy' ? 'bullish' : 'bearish';
  const reasons = Array.isArray(trade.reasons)
    ? trade.reasons.map((item: unknown) => String(item)).filter(Boolean).slice(0, 6)
    : [];
  if (!reasons.length) reasons.push('Cloudflare AI did not provide supporting reasons for this decision.');
  const factors = technical.rows.map(row => ({
    label: row.name,
    detail: row.value,
    tone: row.verdict === 'buy' ? 'up' as const : row.verdict === 'sell' ? 'down' as const : 'flat' as const,
  }));
  const commentary = String(body.commentary || trade.commentary || '').trim();
  const windowText = String(trade.timeframe || WINDOW[req.tf]);
  const headline = action === 'buy' ? `AI sees a potential buy on ${req.tf}`
    : action === 'sell' ? `AI sees a potential sell on ${req.tf}`
      : `AI recommends waiting on ${req.tf}`;

  return {
    source: 'model',
    sym: req.sym,
    tf: req.tf,
    at,
    action,
    bias,
    strength: confidence,
    headline,
    summary: commentary || 'The model returned a trade decision without additional commentary.',
    validUntil: at + VALID_MIN[req.tf] * 60000,
    window: windowText,
    rr,
    levels: {
      entry: round(entry),
      stopLoss: round(stopLoss),
      takeProfit: round(takeProfit),
      support: round(support),
      resistance: round(resistance),
    },
    scenarios: {
      bull: `A sustained move above ${round(resistance)} would strengthen the upside case. Wait for confirmation from the live chart.`,
      bear: `A sustained move below ${round(support)} would weaken the structure. Reassess the setup if that level breaks.`,
    },
    reasons,
    factors,
    risks: [
      'AI analysis is probabilistic and can be wrong.',
      'Re-check the latest quote, spread and scheduled macro events before acting.',
      'A signal can become stale before its displayed validity period ends.',
    ],
  };
}

/* ───── UI state: current selection + last result per market (memory only) ───── */
export const aiState = createStore<{ sym: string; tf: AiTF }>(null, { sym: 'EUR/USD', tf: '1h' });
export const useAiState = () => aiState.use();
const cache = new Map<string, AnalysisResult>();
export const cachedAnalysis = (sym: string, tf: AiTF) => cache.get(`${sym}|${tf}`);
export const rememberAnalysis = (result: AnalysisResult) => { cache.set(`${result.sym}|${result.tf}`, result); };
export const forgetAnalysis = (sym: string, tf: AiTF) => { cache.delete(`${sym}|${tf}`); };

export function buildRequest(sym: string, tf: AiTF, signal?: AbortSignal): AnalysisRequest {
  const candles = getCandles(sym, tf, 120).slice(-120);
  return { sym, tf, price: candles.at(-1)?.c ?? 0, candles, signal };
}
export { useMarket };
