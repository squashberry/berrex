import { BY_SYM } from './instruments';
import { getCandles, useMarket, type TF } from './market';
import { analyse, insight } from './ta';
import { createStore } from '../store/create';

/* ─────────────────────────────────────────────────────────────
   AI ANALYSIS · integration seam
   The UI only talks to `requestAnalysis`. Replace its body with a
   call to your own model / endpoint and return an `AnalysisResult`.
   The built-in version is a PLACEHOLDER built from the app's simple
   rules-based indicators so the screens have something to show; the
   UI labels it "Preview" while `source === 'placeholder'`.
   ───────────────────────────────────────────────────────────── */

export type AiTF = Extract<TF, '15m' | '1h' | '4h' | '1d'>;
export const AI_TFS: { id: AiTF; label: string }[] = [
  { id: '15m', label: '15m' }, { id: '1h', label: '1H' }, { id: '4h', label: '4H' }, { id: '1d', label: '1D' },
];

export type AnalysisRequest = {
  sym: string;
  tf: AiTF;
  price: number;
  /** last N candles so your model gets the same data the user is looking at */
  candles: { t: number; o: number; h: number; l: number; c: number; v: number }[];
  signal?: AbortSignal;
};

export type Bias = 'bullish' | 'bearish' | 'neutral';
export type AnalysisResult = {
  source: 'placeholder' | 'model';
  sym: string; tf: AiTF; at: number;
  bias: Bias;
  /** 0–100 */
  confidence: number;
  headline: string;
  summary: string;
  levels: { entry: number; stopLoss: number; takeProfit: number; support: number; resistance: number };
  scenarios: { bull: string; bear: string };
  factors: { label: string; detail: string; tone: 'up' | 'down' | 'flat' }[];
  risks: string[];
};

export async function requestAnalysis(req: AnalysisRequest): Promise<AnalysisResult> {
  // ▼▼▼ REPLACE THIS BLOCK WITH YOUR MODEL CALL ▼▼▼
  // const res = await fetch('/api/analyse', { method: 'POST', body: JSON.stringify(req), signal: req.signal });
  // return (await res.json()) as AnalysisResult;
  await new Promise(r => setTimeout(r, 2800));
  if (req.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return placeholder(req);
  // ▲▲▲ ───────────────────────────────────────────────── ▲▲▲
}

function placeholder({ sym, tf, price, candles }: AnalysisRequest): AnalysisResult {
  const i = BY_SYM[sym];
  const ta = analyse(sym, candles);
  const bias: Bias = ta.score > 0.15 ? 'bullish' : ta.score < -0.15 ? 'bearish' : 'neutral';
  const hi = Math.max(...candles.slice(-40).map(c => c.h)), lo = Math.min(...candles.slice(-40).map(c => c.l));
  const atr = ta.atr || price * 0.003;
  const dir = bias === 'bearish' ? -1 : 1;
  const d = i.digits;
  const r = (n: number) => Number(n.toFixed(d));
  return {
    source: 'placeholder', sym, tf, at: Date.now(), bias,
    confidence: Math.round(48 + Math.min(Math.abs(ta.score), 1) * 38),
    headline: bias === 'bullish' ? `${sym} leans higher on ${tf}` : bias === 'bearish' ? `${sym} under pressure on ${tf}` : `${sym} is range-bound on ${tf}`,
    summary: insight(sym, ta, ((price / (candles[0]?.o || price)) - 1) * 100),
    levels: { entry: r(price), stopLoss: r(price - dir * atr * 1.6), takeProfit: r(price + dir * atr * 2.8), support: r(lo), resistance: r(hi) },
    scenarios: {
      bull: `A close above ${r(hi)} would open room toward ${r(hi + atr * 2)} as momentum builds.`,
      bear: `A slip under ${r(lo)} would weaken the structure and could extend toward ${r(lo - atr * 2)}.`,
    },
    factors: ta.rows.slice(0, 5).map(x => ({ label: x.name, detail: x.value, tone: x.verdict === 'buy' ? 'up' : x.verdict === 'sell' ? 'down' : 'flat' })),
    risks: ['Simulated prices, for education only', 'Scheduled news can invalidate any technical read', 'Never risk more than you can afford to lose'],
  };
}

/* ───── UI state: current selection + last result per market (memory only) ───── */
export const aiState = createStore<{ sym: string; tf: AiTF }>(null, { sym: 'EUR/USD', tf: '1h' });
export const useAiState = () => aiState.use();
const cache = new Map<string, AnalysisResult>();
export const cachedAnalysis = (sym: string, tf: AiTF) => cache.get(`${sym}|${tf}`);
export const rememberAnalysis = (r: AnalysisResult) => { cache.set(`${r.sym}|${r.tf}`, r); };
export const forgetAnalysis = (sym: string, tf: AiTF) => { cache.delete(`${sym}|${tf}`); };

export function buildRequest(sym: string, tf: AiTF, signal?: AbortSignal): AnalysisRequest {
  const candles = getCandles(sym, tf, 120).slice(-120);
  return { sym, tf, price: candles.at(-1)?.c ?? 0, candles, signal };
}
export { useMarket };
