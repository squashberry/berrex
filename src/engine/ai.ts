import { BY_SYM } from './instruments';
import { loadCandles, market, useMarket, type TF } from './market';
import { buildAnalysisEvidence, validateTradePlan, type AnalysisEvidence, type EngineTF } from './analysis-engine';
import { createStore } from '../store/create';
import { getAccessToken } from './auth';

const AI_ENDPOINT = 'https://berrex-ai.squashberrypay.workers.dev/ai';

export type AiTF = Extract<TF, '15m' | '1h' | '4h' | '1d'>;
export const AI_TFS: { id: AiTF; label: string }[] = [
  { id: '15m', label: '15m' }, { id: '1h', label: '1H' }, { id: '4h', label: '4H' }, { id: '1d', label: '1D' },
];

export type AnalysisRequest = { sym: string; tf: AiTF; signal?: AbortSignal };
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
  mtf?: { tf: AiTF; relation: 'higher' | 'lower'; bias: Bias }[];
  scenarios: { bull: string; bear: string };
  reasons: string[];
  factors: { label: string; detail: string; tone: 'up' | 'down' | 'flat' }[];
  risks: string[];
};

const VALID_MIN: Record<AiTF, number> = { '15m': 5, '1h': 15, '4h': 30, '1d': 60 };
const WINDOW: Record<AiTF, string> = {
  '15m': '5–15 min', '1h': '30–90 min', '4h': '2–8 hours', '1d': '1–3 days',
};
const CONTEXT_TFS: Record<AiTF, { tf: AiTF; relation: 'higher' | 'lower' }[]> = {
  '15m': [{ tf: '1h', relation: 'higher' }, { tf: '4h', relation: 'higher' }],
  '1h': [{ tf: '15m', relation: 'lower' }, { tf: '4h', relation: 'higher' }, { tf: '1d', relation: 'higher' }],
  '4h': [{ tf: '1h', relation: 'lower' }, { tf: '1d', relation: 'higher' }],
  // Weekly history is not exposed by the market-data API yet; 4H is shown as
  // execution context rather than mislabelled as a higher-timeframe signal.
  '1d': [{ tf: '4h', relation: 'lower' }],
};

function abortIfNeeded(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
}

export type DailyLimit = { blocked: boolean; used: number; limit: number; resetAt: number };
export function nextUtcMidnight() { const d = new Date(); d.setUTCHours(24, 0, 0, 0); return d.getTime(); }
export function nextLocalMidnight() { const d = new Date(); d.setHours(24, 0, 0, 0); return d.getTime(); }
export function checkDailyLimit(): DailyLimit {
  const preview = (import.meta.env as unknown as Record<string, string | undefined>).VITE_AI_LIMIT_PREVIEW === '1';
  return { blocked: preview, used: 3, limit: 3, resetAt: nextUtcMidnight() };
}

type WorkerTrade = {
  decision: 'BUY' | 'SELL' | 'WAIT';
  commentary: string;
  reasons: string[];
  bullScenario: string;
  bearScenario: string;
  risks: string[];
  planAssessment: 'PASS' | 'REJECT';
  planIssues: string[];
};

export async function requestAnalysis(req: AnalysisRequest): Promise<AnalysisResult> {
  abortIfNeeded(req.signal);
  const instrument = BY_SYM[req.sym];
  if (!instrument) throw new Error('This instrument is not supported by AI analysis.');

  // Fetch the selected timeframe and independent context timeframes. Each is
  // required to contain a sufficiently long history before it influences a trade.
  const frames = CONTEXT_TFS[req.tf];
  const [primaryResult, ...contextResults] = await Promise.all([
    loadCandles(req.sym, req.tf, 160),
    ...frames.map(item => loadCandles(req.sym, item.tf, 120).catch(() => [])),
  ]);
  abortIfNeeded(req.signal);

  const context = frames.map((frame, index) => ({
    ...frame,
    candles: contextResults[index] ?? [],
  }));
  // Re-read the quote after candle requests complete so the evidence uses the
  // latest accepted quote, not the price captured before a slow history fetch.
  const quote = market.get().quotes[req.sym];
  if (!quote?.live || quote.price <= 0) {
    throw new Error('Live market data is not available for this instrument yet.');
  }

  const evidence: AnalysisEvidence = buildAnalysisEvidence({
    symbol: req.sym,
    timeframe: req.tf as EngineTF,
    quote,
    instrument,
    candles: primaryResult,
    contexts: context,
  });
  if (!evidence.dataQuality.ready) {
    throw new Error(`Analysis paused to avoid a misleading signal: ${evidence.dataQuality.reasons.join(' ')}`);
  }

  const allowedDirections = [
    ...(evidence.eligibility.buy.allowed ? ['BUY'] : []),
    ...(evidence.eligibility.sell.allowed ? ['SELL'] : []),
    'WAIT',
  ];
  const accessToken = await getAccessToken();
  const response = await fetch(AI_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    signal: req.signal,
    body: JSON.stringify({
      task: 'trade-analysis',
      symbol: req.sym,
      timeframe: req.tf,
      allowedDirections,
      evidence,
    }),
  });

  let body: any;
  try { body = await response.json(); }
  catch { throw new Error('Cloudflare AI returned an unreadable response.'); }
  if (response.status === 429 || body?.error === 'DAILY_LIMIT_REACHED') {
    const q = body?.quota ?? {};
    const limit = Number(q.limit) > 0 ? Number(q.limit) : 5;
    const raw = q.resetAt ?? q.reset_at ?? q.resetsAt ?? q.reset;
    const parsed = typeof raw === 'number' ? (raw < 1e12 ? raw * 1000 : raw) : Date.parse(String(raw ?? ''));
    const info: DailyLimit = {
      blocked: true, used: Number(q.used) > 0 ? Number(q.used) : limit, limit,
      resetAt: Number.isFinite(parsed) && parsed > Date.now() ? parsed : nextUtcMidnight(),
    };
    throw Object.assign(new Error(body?.message || 'Daily AI limit reached.'), { code: 'daily_limit', info });
  }
  if (!response.ok) throw new Error(body?.message || body?.error || body?.detail || `Cloudflare AI returned HTTP ${response.status}`);

  const trade = body?.trade as WorkerTrade | undefined;
  if (!trade || !['BUY', 'SELL', 'WAIT'].includes(String(trade.decision).toUpperCase())) {
    throw new Error('Cloudflare AI did not return a valid analysis decision.');
  }

  // Defense in depth: the model must approve the exact candidate plan, the
  // independent client validator must pass, and the latest quote must still be executable.
  const proposed = String(trade.decision).toUpperCase();
  const proposedAction: Action = proposed === 'WAIT' ? 'wait' : proposed === 'BUY' ? 'buy' : 'sell';
  const proposedPlan = proposedAction === 'buy' ? evidence.eligibility.buy
    : proposedAction === 'sell' ? evidence.eligibility.sell : null;
  const planValidation = proposedPlan ? validateTradePlan({
    side: proposedAction as 'buy' | 'sell',
    plan: proposedPlan,
    bid: evidence.quote.bid,
    ask: evidence.quote.ask,
    atrValue: evidence.indicators.atr14,
    digits: evidence.instrument.digits,
    supports: evidence.structure.support,
    resistances: evidence.structure.resistance,
  }) : null;
  let action: Action = proposedAction;
  const safetyWaitReasons: string[] = [];
  if (action === 'buy' && !evidence.eligibility.buy.allowed) {
    action = 'wait';
    safetyWaitReasons.push('The BUY plan did not pass the local execution checks.');
  }
  if (action === 'sell' && !evidence.eligibility.sell.allowed) {
    action = 'wait';
    safetyWaitReasons.push('The SELL plan did not pass the local execution checks.');
  }
  if (action !== 'wait' && trade.planAssessment !== 'PASS') {
    action = 'wait';
    safetyWaitReasons.push('The AI rejected or could not verify the proposed execution levels.');
    if (trade.planIssues.length) safetyWaitReasons.push(...trade.planIssues.slice(0, 2));
  }
  if (action !== 'wait' && !planValidation?.valid) {
    action = 'wait';
    safetyWaitReasons.push(planValidation?.reasons[0] || 'The independent execution-plan validation failed.');
  }

  if (action !== 'wait') {
    const latestQuote = market.get().quotes[req.sym];
    const maxQuoteAge: Record<AiTF, number> = {
      '15m': 20 * 60_000, '1h': 45 * 60_000, '4h': 2 * 60 * 60_000, '1d': 36 * 60 * 60_000,
    };
    const quoteAge = latestQuote ? Date.now() - latestQuote.ts : Infinity;
    const latestEntry = action === 'buy' ? latestQuote?.ask : latestQuote?.bid;
    const maxEntryDrift = Math.max(evidence.indicators.atr14 * 0.2, instrument.pip * 2);
    if (!latestQuote?.live || !Number.isFinite(quoteAge) || quoteAge < -60_000 ||
        quoteAge > maxQuoteAge[req.tf] || !Number.isFinite(latestEntry) || latestEntry <= 0 ||
        Math.abs((latestEntry as number) - (proposedPlan?.entry ?? 0)) > maxEntryDrift) {
      action = 'wait';
      safetyWaitReasons.push('Price moved or market data changed while analysis was running. Refresh for a new signal.');
    }
  }

  const plan = action === 'buy' ? evidence.eligibility.buy
    : action === 'sell' ? evidence.eligibility.sell : null;
  const current = quote.price;
  const support = evidence.structure.support[0]?.price ?? evidence.structure.recentLow;
  const resistance = evidence.structure.resistance[0]?.price ?? evidence.structure.recentHigh;
  const levels = {
    entry: plan?.entry ?? current,
    stopLoss: plan?.stopLoss ?? current,
    takeProfit: plan?.takeProfit ?? current,
    support,
    resistance,
  };
  const directionalBias: Bias = action === 'buy' ? 'bullish' : action === 'sell' ? 'bearish'
    : evidence.scoring.net > 1 ? 'bullish' : evidence.scoring.net < -1 ? 'bearish' : 'neutral';
  const factors = evidence.indicators.factors.map(row => ({
    label: row.label,
    detail: row.detail,
    tone: row.verdict === 'up' ? 'up' as const : row.verdict === 'down' ? 'down' as const : 'flat' as const,
  }));
  const reasons = Array.isArray(trade.reasons)
    ? trade.reasons.map(x => String(x).slice(0, 220)).filter(Boolean).slice(0, 6) : [];
  if (action === 'wait') {
    const waitReason = evidence.eligibility.buy.allowed || evidence.eligibility.sell.allowed
      ? 'The AI did not approve a trade plan; no trade is recommended.'
      : `No trade passed the risk filters. Buy: ${evidence.eligibility.buy.reason} Sell: ${evidence.eligibility.sell.reason}`;
    if (!reasons.length) reasons.push(waitReason);
    if (safetyWaitReasons.length) reasons.unshift(...safetyWaitReasons);
  }
  const at = Date.now();
  const validUntil = at + VALID_MIN[req.tf] * 60_000;
  const headline = action === 'buy' ? `AI sees a potential buy on ${req.tf}`
    : action === 'sell' ? `AI sees a potential sell on ${req.tf}`
      : `AI recommends waiting on ${req.tf}`;
  const bullScenario = String(trade.bullScenario || `A sustained move above ${levels.resistance.toFixed(instrument.digits)} would strengthen the upside case.`);
  const bearScenario = String(trade.bearScenario || `A sustained move below ${levels.support.toFixed(instrument.digits)} would weaken the structure.`);
  const risks = Array.isArray(trade.risks) ? trade.risks.map(x => String(x)).slice(0, 5) : [];

  return {
    source: 'model',
    sym: req.sym,
    tf: req.tf,
    at,
    action,
    bias: directionalBias,
    // This is a rules-based evidence-quality score, not a probability of profit.
    strength: evidence.scoring.quality,
    headline,
    summary: String(trade.commentary || body.commentary || '').trim() || 'No additional commentary was returned.',
    validUntil,
    window: WINDOW[req.tf],
    rr: plan?.rr ?? 0,
    levels,
    mtf: evidence.multiTimeframe.map(x => ({ tf: x.tf, relation: x.relation, bias: x.bias })),
    scenarios: { bull: bullScenario, bear: bearScenario },
    reasons: reasons.length ? reasons : ['The model did not return concise supporting reasons.'],
    factors,
    risks: [
      ...risks,
      'The evidence-quality score is not a probability or guaranteed win rate.',
      'Recheck the quote, spread and economic calendar; the analysis can become stale before its timer ends.',
      ...(evidence.quote.source === 'Biquote' ? ['The current quote is indicative; Yahoo Finance supplies the historical candles. Check the cross-feed price difference.'] : []),
      ...(req.tf === '1d' ? ['Weekly trend confirmation is unavailable in this market-data feed.'] : []),
    ].slice(0, 6),
  };
}

export const aiState = createStore<{ sym: string; tf: AiTF }>(null, { sym: 'EUR/USD', tf: '1h' });
export const useAiState = () => aiState.use();
const cache = new Map<string, AnalysisResult>();
export const cachedAnalysis = (sym: string, tf: AiTF) => cache.get(`${sym}|${tf}`);
export const rememberAnalysis = (result: AnalysisResult) => { cache.set(`${result.sym}|${result.tf}`, result); };
export const forgetAnalysis = (sym: string, tf: AiTF) => { cache.delete(`${sym}|${tf}`); };

export function buildRequest(sym: string, tf: AiTF, signal?: AbortSignal): AnalysisRequest {
  return { sym, tf, signal };
}
export { useMarket };
