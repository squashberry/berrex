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
export type Action = 'buy' | 'sell' | 'wait';
export type AnalysisResult = {
  source: 'placeholder' | 'model';
  sym: string; tf: AiTF; at: number;
  /** the explicit call: BUY NOW / SELL NOW / WAIT */
  action: Action;
  bias: Bias;
  /** 0–100 · how strongly the signals agree */
  strength: number;
  headline: string;
  summary: string;
  /** epoch ms: signal is considered stale after this */
  validUntil: number;
  /** expected holding window, e.g. "5–15 min" */
  window: string;
  /** reward ÷ risk, e.g. 2.5 means 1 : 2.5 */
  rr: number;
  levels: { entry: number; stopLoss: number; takeProfit: number; takeProfit2?: number; support: number; resistance: number };
  /** what each timeframe says (optional, shown as an alignment strip) */
  mtf?: { tf: AiTF; bias: Bias }[];
  scenarios: { bull: string; bear: string };
  /** numbered reasons shown under "Why this setup" */
  reasons: string[];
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

const VALID_MIN: Record<AiTF, number> = { '15m': 5, '1h': 15, '4h': 30, '1d': 60 };
const WINDOW: Record<AiTF, string> = { '15m': '5–15 min', '1h': '30–90 min', '4h': '2–8 hours', '1d': '1–3 days' };
const biasOf = (score: number): Bias => (score > 0.15 ? 'bullish' : score < -0.15 ? 'bearish' : 'neutral');

function placeholder({ sym, tf, price, candles }: AnalysisRequest): AnalysisResult {
  const i = BY_SYM[sym];
  const ta = analyse(sym, candles);
  const bias = biasOf(ta.score);
  const action: Action = ta.score > 0.3 ? 'buy' : ta.score < -0.3 ? 'sell' : 'wait';
  const hi = Math.max(...candles.slice(-40).map(c => c.h)), lo = Math.min(...candles.slice(-40).map(c => c.l));
  const atr = ta.atr || price * 0.003;
  const dir = action === 'sell' ? -1 : 1;
  const r = (n: number) => Number(n.toFixed(i.digits));
  const risk = atr * 1.4, reward = atr * 3;
  const mtf = AI_TFS.map(t => ({ tf: t.id, bias: t.id === tf ? bias : biasOf(analyse(sym, getCandles(sym, t.id, 120)).score) }));
  const up = ta.rows.filter(x => x.verdict === 'buy').length, down = ta.rows.filter(x => x.verdict === 'sell').length;
  return {
    source: 'placeholder', sym, tf, at: Date.now(), action, bias,
    strength: Math.round(42 + Math.min(Math.abs(ta.score), 1) * 50),
    validUntil: Date.now() + VALID_MIN[tf] * 60000,
    window: WINDOW[tf], rr: Number((reward / risk).toFixed(1)),
    headline: action === 'buy' ? `Buy setup on ${tf}` : action === 'sell' ? `Sell setup on ${tf}` : `No clean setup on ${tf}`,
    summary: insight(sym, ta, ((price / (candles[0]?.o || price)) - 1) * 100),
    levels: { entry: r(price), stopLoss: r(price - dir * risk), takeProfit: r(price + dir * reward), takeProfit2: r(price + dir * reward * 1.6), support: r(lo), resistance: r(hi) },
    mtf,
    scenarios: {
      bull: `A close above ${r(hi)} would open room toward ${r(hi + atr * 2)} as momentum builds.`,
      bear: `A slip under ${r(lo)} would weaken the structure and could extend toward ${r(lo - atr * 2)}.`,
    },
    reasons: [
      `${up} of ${ta.rows.length} indicators lean up, ${down} lean down.`,
      ta.macd.hist >= 0 ? 'Momentum (MACD) is positive.' : 'Momentum (MACD) is negative.',
      `RSI is ${ta.rsi.toFixed(0)}, ${ta.rsi > 68 ? 'stretched' : ta.rsi < 32 ? 'washed out' : 'in a healthy zone'}.`,
      'Check spread and scheduled news before acting.',
    ],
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
