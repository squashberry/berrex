import type { Candle, Quote, TF } from './market';
import type { Instrument } from './instruments';

export type EngineBias = 'bullish' | 'bearish' | 'neutral';
export type EngineVerdict = 'up' | 'down' | 'flat';
export type EngineTF = Extract<TF, '15m' | '1h' | '4h' | '1d'>;
export type EngineFactor = { label: string; detail: string; verdict: EngineVerdict };
export type SwingLevel = { price: number; touches: number; ageBars: number };
export type PlanValidation = {
  valid: boolean;
  reasons: string[];
  calculatedRR: number;
  calculatedRiskAtr: number;
};
export type TradePlan = {
  allowed: boolean;
  reason: string;
  entry: number;
  stopLoss: number;
  takeProfit: number;
  rr: number;
  riskAtr: number;
  spreadAtr: number | null;
  validation: PlanValidation;
};
export type TimeframeContext = {
  tf: EngineTF;
  relation: 'higher' | 'lower';
  bias: EngineBias;
  trend: EngineBias;
  rsi: number;
  adx: number;
  close: number;
  ema20: number;
  ema50: number;
  bars: number;
};
export type AnalysisEvidence = {
  version: 2;
  symbol: string;
  timeframe: EngineTF;
  instrument: { digits: number; pip: number };
  generatedAt: number;
  quote: {
    price: number; bid: number; ask: number; ageMs: number; source: string;
    spread: number | null; spreadAtr: number | null; change24h: number;
  };
  candles: {
    bars: number; lastClosedAt: number; ageMs: number; latestClose: number;
    quoteDeviationAtr: number; sample: number[][];
  };
  indicators: {
    rsi14: number; ema20: number; ema50: number; sma20: number;
    macd: { line: number; signal: number; histogram: number; previousHistogram: number };
    atr14: number; adx14: number; plusDi: number; minusDi: number;
    bollinger: { upper: number; middle: number; lower: number; percentB: number; bandwidthPct: number };
    stochastic: { k: number; d: number };
    volume: { available: boolean; latest: number | null; average20: number | null; relative: number | null };
    factors: EngineFactor[];
  };
  structure: {
    trend: EngineBias; swing: EngineBias; regime: 'trending' | 'ranging' | 'weak-trend';
    support: SwingLevel[]; resistance: SwingLevel[];
    recentHigh: number; recentLow: number; lastPattern: string;
  };
  multiTimeframe: TimeframeContext[];
  scoring: {
    bullish: number; bearish: number; net: number; quality: number;
    adxTrendConfirmed: boolean; timeframeAligned: boolean;
  };
  eligibility: { buy: TradePlan; sell: TradePlan };
  dataQuality: { ready: boolean; reasons: string[] };
};

const TF_MS: Record<EngineTF, number> = {
  '15m': 15 * 60_000, '1h': 60 * 60_000, '4h': 4 * 60 * 60_000, '1d': 24 * 60 * 60_000,
};
const safeDigits = (d: number) => Math.max(0, Math.min(10, Math.trunc(d)));
const roundTo = (v: number, d: number) => Number(v.toFixed(safeDigits(d)));
const roundDown = (v: number, d: number) => {
  const scale = 10 ** safeDigits(d);
  return Math.floor(v * scale + 1e-8) / scale;
};
const roundUp = (v: number, d: number) => {
  const scale = 10 ** safeDigits(d);
  return Math.ceil(v * scale - 1e-8) / scale;
};
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const mean = (v: number[]) => v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
const tail = <T,>(v: T[]) => v[v.length - 1];

function normalizeCandles(input: Candle[]): Candle[] {
  const rows = input.filter(c =>
    Number.isFinite(c.t) && c.t > 0 &&
    [c.o, c.h, c.l, c.c].every(v => Number.isFinite(v) && v > 0) &&
    c.h >= Math.max(c.o, c.c, c.l) && c.l <= Math.min(c.o, c.c, c.h)
  ).sort((a, b) => a.t - b.t);
  return rows.filter((c, i) => i === 0 || c.t > rows[i - 1].t);
}

function completedCandles(input: Candle[], tf: EngineTF, now: number): Candle[] {
  // Provider timestamps denote candle-open time. Exclude the still-forming bar.
  return normalizeCandles(input).filter(c => c.t + TF_MS[tf] <= now - 2_000);
}

function ema(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = values.map(() => null);
  if (values.length < period) return out;
  let previous = mean(values.slice(0, period));
  out[period - 1] = previous;
  const alpha = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    previous = values[i] * alpha + previous * (1 - alpha);
    out[i] = previous;
  }
  return out;
}

function rsi(values: number[], period = 14): number | null {
  if (values.length < period + 1) return null;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const delta = values[i] - values[i - 1];
    gains += Math.max(delta, 0);
    losses += Math.max(-delta, 0);
  }
  let avgGain = gains / period, avgLoss = losses / period;
  for (let i = period + 1; i < values.length; i++) {
    const delta = values[i] - values[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(delta, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-delta, 0)) / period;
  }
  if (avgGain === 0 && avgLoss === 0) return 50;
  if (avgLoss === 0) return 100;
  if (avgGain === 0) return 0;
  return 100 - 100 / (1 + avgGain / avgLoss);
}

function atr(candles: Candle[], period = 14): number | null {
  if (candles.length < period + 1) return null;
  const ranges: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], p = candles[i - 1];
    ranges.push(Math.max(c.h - c.l, Math.abs(c.h - p.c), Math.abs(c.l - p.c)));
  }
  let value = mean(ranges.slice(0, period));
  for (let i = period; i < ranges.length; i++) value = (value * (period - 1) + ranges[i]) / period;
  return value;
}

function macd(values: number[]) {
  const fast = ema(values, 12), slow = ema(values, 26);
  const line: (number | null)[] = values.map((_, i) =>
    fast[i] !== null && slow[i] !== null ? (fast[i] as number) - (slow[i] as number) : null
  );
  const first = line.findIndex(v => v !== null);
  const valid = line.slice(first).map(v => v as number);
  const signal = ema(valid, 9);
  const histogram = valid.map((v, i) => signal[i] === null ? null : v - (signal[i] as number));
  const n = histogram.length;
  return {
    line: valid[n - 1] ?? 0, signal: signal[n - 1] ?? 0,
    histogram: histogram[n - 1] ?? 0, previousHistogram: histogram[n - 2] ?? 0,
  };
}

function dmi(candles: Candle[], period = 14) {
  if (candles.length < period * 2 + 1) return { adx: null, plusDi: null, minusDi: null };
  const trs: number[] = [], plus: number[] = [], minus: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], p = candles[i - 1];
    const up = c.h - p.h, down = p.l - c.l;
    trs.push(Math.max(c.h - c.l, Math.abs(c.h - p.c), Math.abs(c.l - p.c)));
    plus.push(up > down && up > 0 ? up : 0);
    minus.push(down > up && down > 0 ? down : 0);
  }
  // Wilder's DMI starts with sums, then applies the smoothed rolling update.
  let tr = trs.slice(0, period).reduce((a, b) => a + b, 0);
  let p = plus.slice(0, period).reduce((a, b) => a + b, 0);
  let m = minus.slice(0, period).reduce((a, b) => a + b, 0);
  const current = () => {
    const plusDi = tr > 0 ? 100 * p / tr : 0;
    const minusDi = tr > 0 ? 100 * m / tr : 0;
    return { plusDi, minusDi, dx: plusDi + minusDi ? 100 * Math.abs(plusDi - minusDi) / (plusDi + minusDi) : 0 };
  };
  const dx: number[] = [current().dx];
  for (let i = period; i < trs.length; i++) {
    tr = tr - tr / period + trs[i];
    p = p - p / period + plus[i];
    m = m - m / period + minus[i];
    dx.push(current().dx);
  }
  if (dx.length < period) return { adx: null, plusDi: null, minusDi: null };
  let adxValue = mean(dx.slice(0, period));
  for (let i = period; i < dx.length; i++) adxValue = (adxValue * (period - 1) + dx[i]) / period;
  const end = current();
  return { adx: adxValue, plusDi: end.plusDi, minusDi: end.minusDi };
}

function bollinger(values: number[], period = 20, multiplier = 2) {
  const window = values.slice(-period), middle = mean(window);
  const deviation = Math.sqrt(mean(window.map(v => (v - middle) ** 2)));
  const upper = middle + multiplier * deviation, lower = middle - multiplier * deviation;
  const width = upper - lower;
  return {
    upper, middle, lower,
    percentB: width > 0 ? (tail(values) - lower) / width : 0.5,
    bandwidthPct: middle > 0 ? width / middle * 100 : 0,
  };
}

function stochastic(candles: Candle[], period = 14, smooth = 3) {
  const kValues: number[] = [];
  for (let i = Math.max(period - 1, candles.length - smooth); i < candles.length; i++) {
    const window = candles.slice(i - period + 1, i + 1);
    const high = Math.max(...window.map(c => c.h)), low = Math.min(...window.map(c => c.l));
    kValues.push(high > low ? (candles[i].c - low) / (high - low) * 100 : 50);
  }
  return { k: tail(kValues) ?? 50, d: mean(kValues.slice(-smooth)) };
}

function findSwingLevels(candles: Candle[], atrValue: number, price: number) {
  const pivots: { price: number; index: number; side: 'high' | 'low' }[] = [];
  const start = Math.max(3, candles.length - 100);
  for (let i = start; i < candles.length - 3; i++) {
    const window = candles.slice(i - 3, i + 4), candle = candles[i];
    if (window.every((x, j) => j === 3 || candle.h >= x.h) && window.some((x, j) => j !== 3 && candle.h > x.h)) {
      pivots.push({ price: candle.h, index: i, side: 'high' });
    }
    if (window.every((x, j) => j === 3 || candle.l <= x.l) && window.some((x, j) => j !== 3 && candle.l < x.l)) {
      pivots.push({ price: candle.l, index: i, side: 'low' });
    }
  }
  const tolerance = Math.max(atrValue * 0.2, price * 0.00005);
  const clusters: { price: number; touches: number; index: number; side: 'high' | 'low' }[] = [];
  for (const pivot of pivots) {
    const match = clusters.find(x => x.side === pivot.side && Math.abs(x.price - pivot.price) <= tolerance);
    if (match) {
      match.price = (match.price * match.touches + pivot.price) / (match.touches + 1);
      match.touches++;
      match.index = Math.max(match.index, pivot.index);
    } else clusters.push({ ...pivot, touches: 1 });
  }
  const support = clusters.filter(x => x.side === 'low' && x.price < price)
    .sort((a, b) => b.price - a.price).slice(0, 3)
    .map(x => ({ price: x.price, touches: x.touches, ageBars: candles.length - 1 - x.index }));
  const resistance = clusters.filter(x => x.side === 'high' && x.price > price)
    .sort((a, b) => a.price - b.price).slice(0, 3)
    .map(x => ({ price: x.price, touches: x.touches, ageBars: candles.length - 1 - x.index }));
  return { support, resistance };
}

function swingStructure(candles: Candle[]): EngineBias {
  const pivots: { value: number; side: 'high' | 'low' }[] = [];
  for (let i = Math.max(3, candles.length - 90); i < candles.length - 3; i++) {
    const window = candles.slice(i - 3, i + 4), c = candles[i];
    if (window.every((x, j) => j === 3 || c.h >= x.h) && window.some((x, j) => j !== 3 && c.h > x.h)) pivots.push({ value: c.h, side: 'high' });
    if (window.every((x, j) => j === 3 || c.l <= x.l) && window.some((x, j) => j !== 3 && c.l < x.l)) pivots.push({ value: c.l, side: 'low' });
  }
  const highs = pivots.filter(x => x.side === 'high').slice(-2);
  const lows = pivots.filter(x => x.side === 'low').slice(-2);
  if (highs.length < 2 || lows.length < 2) return 'neutral';
  if (highs[1].value > highs[0].value && lows[1].value > lows[0].value) return 'bullish';
  if (highs[1].value < highs[0].value && lows[1].value < lows[0].value) return 'bearish';
  return 'neutral';
}

function candlePattern(candles: Candle[]): string {
  if (candles.length < 2) return 'insufficient candles';
  const a = candles[candles.length - 2], b = tail(candles);
  const body = Math.abs(b.c - b.o), range = Math.max(b.h - b.l, 1e-12);
  const upperWick = b.h - Math.max(b.o, b.c), lowerWick = Math.min(b.o, b.c) - b.l;
  const previousBody = Math.abs(a.c - a.o);
  if (a.c < a.o && b.c > b.o && b.o <= a.c && b.c >= a.o && body >= previousBody * 0.8) return 'bullish engulfing';
  if (a.c > a.o && b.c < b.o && b.o >= a.c && b.c <= a.o && body >= previousBody * 0.8) return 'bearish engulfing';
  if (body > 0 && lowerWick >= body * 2.2 && upperWick <= body * 0.8 && b.c >= b.o && body / range < 0.4) return 'bullish rejection wick';
  if (body > 0 && upperWick >= body * 2.2 && lowerWick <= body * 0.8 && b.c <= b.o && body / range < 0.4) return 'bearish rejection wick';
  if (body / range < 0.12) return 'indecision / small-body candle';
  return b.c > b.o ? 'bullish candle close' : b.c < b.o ? 'bearish candle close' : 'flat candle';
}

function summarizeTimeframe(candlesInput: Candle[], tf: EngineTF, relation: 'higher' | 'lower', now: number): TimeframeContext | null {
  const candles = completedCandles(candlesInput, tf, now);
  if (candles.length < 55) return null;
  const closes = candles.map(c => c.c), e20 = tail(ema(closes, 20)), e50 = tail(ema(closes, 50));
  const rv = rsi(closes), av = dmi(candles), mv = macd(closes);
  if (e20 === null || e50 === null || rv === null || av.adx === null) return null;
  const latest = tail(candles);
  const maxAge = tf === '1d' ? 4 * TF_MS[tf] : 3 * TF_MS[tf];
  if (now - (latest.t + TF_MS[tf]) > maxAge) return null;
  const trend: EngineBias = latest.c > e20 && e20 > e50 ? 'bullish'
    : latest.c < e20 && e20 < e50 ? 'bearish' : 'neutral';
  const bias: EngineBias = trend !== 'neutral' && av.adx >= 16 &&
    ((trend === 'bullish' && mv.histogram > 0 && rv >= 48 && rv <= 72) ||
     (trend === 'bearish' && mv.histogram < 0 && rv >= 28 && rv <= 52)) ? trend : 'neutral';
  return {
    tf, relation, bias, trend, rsi: Number(rv.toFixed(1)), adx: Number(av.adx.toFixed(1)),
    close: latest.c, ema20: e20, ema50: e50, bars: candles.length,
  };
}

export function validateTradePlan(args: {
  side: 'buy' | 'sell';
  plan: Pick<TradePlan, 'entry' | 'stopLoss' | 'takeProfit' | 'rr' | 'riskAtr' | 'spreadAtr'>;
  bid: number;
  ask: number;
  atrValue: number;
  digits: number;
  supports?: SwingLevel[];
  resistances?: SwingLevel[];
}): PlanValidation {
  const { side, plan, bid, ask, atrValue, digits } = args;
  const reasons: string[] = [];
  const safeDigits = Math.max(0, Math.min(10, Math.trunc(digits)));
  const tick = 10 ** -safeDigits;
  const rounded = (value: number) => roundTo(value, safeDigits);
  const quoteValid = Number.isFinite(bid) && Number.isFinite(ask) && bid > 0 && ask >= bid;
  const numbersValid = [plan.entry, plan.stopLoss, plan.takeProfit, plan.rr, plan.riskAtr, atrValue]
    .every(Number.isFinite) && plan.entry > 0 && plan.stopLoss > 0 && plan.takeProfit > 0 && atrValue > 0;

  if (!quoteValid) reasons.push('The bid/ask quote is invalid.');
  if (!numbersValid) reasons.push('One or more proposed execution prices or risk values are invalid.');

  if (quoteValid && Number.isFinite(plan.entry)) {
    const expectedEntry = rounded(side === 'buy' ? ask : bid);
    if (Math.abs(plan.entry - expectedEntry) > tick * 0.51) {
      reasons.push('The entry does not match the executable ask/bid for this direction.');
    }
  }

  if (numbersValid) {
    if (side === 'buy') {
      if (!(plan.stopLoss < plan.entry - tick * 0.5)) reasons.push('A BUY stop-loss must be below its entry.');
      if (!(plan.takeProfit > plan.entry + tick * 0.5)) reasons.push('A BUY take-profit must be above its entry.');
    } else {
      if (!(plan.stopLoss > plan.entry + tick * 0.5)) reasons.push('A SELL stop-loss must be above its entry.');
      if (!(plan.takeProfit < plan.entry - tick * 0.5)) reasons.push('A SELL take-profit must be below its entry.');
    }
  }

  const risk = numbersValid ? Math.abs(plan.entry - plan.stopLoss) : 0;
  const reward = numbersValid ? Math.abs(plan.takeProfit - plan.entry) : 0;
  const calculatedRiskAtr = numbersValid && atrValue > 0 ? risk / atrValue : 0;
  const calculatedRR = risk > 0 ? reward / risk : 0;

  if (numbersValid && (calculatedRiskAtr < 0.8 || calculatedRiskAtr > 2.5)) {
    reasons.push('The stop distance is outside the allowed 0.8–2.5 ATR band.');
  }
  if (numbersValid && (calculatedRR < 1.5 || calculatedRR > 2.1)) {
    reasons.push('The recalculated reward/risk ratio is outside the allowed 1.5R–2.1R band.');
  }
  if (Number.isFinite(plan.rr) && Math.abs(plan.rr - calculatedRR) > 0.08) {
    reasons.push('The supplied reward/risk value does not match the actual price levels.');
  }
  if (Number.isFinite(plan.riskAtr) && Math.abs(plan.riskAtr - calculatedRiskAtr) > 0.08) {
    reasons.push('The supplied ATR risk value does not match the actual stop distance.');
  }

  if (quoteValid && Number.isFinite(atrValue) && atrValue > 0) {
    const actualSpreadAtr = (ask - bid) / atrValue;
    if (actualSpreadAtr > 0.22) reasons.push('The live spread exceeds 0.22 ATR.');
    if (plan.spreadAtr !== null && Number.isFinite(plan.spreadAtr) &&
        Math.abs(plan.spreadAtr - actualSpreadAtr) > 0.02) {
      reasons.push('The supplied spread/ATR value does not match the live quote.');
    }
  }

  const support = args.supports?.[0];
  const resistance = args.resistances?.[0];
  if (numbersValid && side === 'buy') {
    if (support && support.price < plan.entry && !(plan.stopLoss < support.price)) {
      reasons.push('The BUY stop-loss is not below the nearest support invalidation level.');
    }
    if (resistance && resistance.price > plan.entry && !(plan.takeProfit < resistance.price)) {
      reasons.push('The BUY take-profit crosses the nearest overhead resistance.');
    }
  }
  if (numbersValid && side === 'sell') {
    if (resistance && resistance.price > plan.entry && !(plan.stopLoss > resistance.price)) {
      reasons.push('The SELL stop-loss is not above the nearest resistance invalidation level.');
    }
    if (support && support.price < plan.entry && !(plan.takeProfit > support.price)) {
      reasons.push('The SELL take-profit crosses the nearest underlying support.');
    }
  }

  return {
    valid: reasons.length === 0,
    reasons,
    calculatedRR: Number(calculatedRR.toFixed(3)),
    calculatedRiskAtr: Number(calculatedRiskAtr.toFixed(3)),
  };
}

function createPlan(args: {
  side: 'buy' | 'sell'; instrument: Instrument; price: number; bid: number; ask: number;
  atrValue: number; supports: SwingLevel[]; resistances: SwingLevel[]; spreadAtr: number | null;
  ready: boolean; directionScore: number; opposingScore: number; adxValue: number;
  higher: TimeframeContext[];
}): TradePlan {
  const {
    side, instrument, price, bid, ask, atrValue, supports, resistances, spreadAtr,
    ready, directionScore, opposingScore, adxValue, higher,
  } = args;
  const entry = side === 'buy' ? (ask > 0 ? ask : price) : (bid > 0 ? bid : price);
  const spread = bid > 0 && ask >= bid ? ask - bid : 0;
  const buffer = Math.max(atrValue * 0.18, spread * 1.5, instrument.pip * 2);
  const support = supports[0]?.price;
  const resistance = resistances[0]?.price;
  const stopLoss = side === 'buy'
    ? (support !== undefined ? Math.min(support - buffer, entry - atrValue * 0.8) : entry - atrValue * 1.35)
    : (resistance !== undefined ? Math.max(resistance + buffer, entry + atrValue * 0.8) : entry + atrValue * 1.35);
  const risk = Math.abs(entry - stopLoss);
  const riskAtr = atrValue > 0 ? risk / atrValue : Infinity;
  const twoRTarget = side === 'buy' ? entry + risk * 2 : entry - risk * 2;
  const structureTarget = side === 'buy' && resistance !== undefined
    ? resistance - buffer
    : side === 'sell' && support !== undefined ? support + buffer : null;
  const structureTargetIsOnCorrectSide = structureTarget !== null &&
    (side === 'buy' ? structureTarget > entry : structureTarget < entry);
  const takeProfit = structureTargetIsOnCorrectSide && (
    side === 'buy' ? structureTarget < twoRTarget : structureTarget > twoRTarget
  ) ? structureTarget : twoRTarget;
  const reward = Math.abs(takeProfit - entry);
  const digits = instrument.digits;
  const roundedEntry = roundTo(entry, digits);
  // Round protective prices away from nearby structure, never toward a
  // support/resistance boundary where a tick of rounding could invalidate it.
  const roundedStop = side === 'buy' ? roundDown(stopLoss, digits) : roundUp(stopLoss, digits);
  const roundedTarget = side === 'buy' ? roundDown(takeProfit, digits) : roundUp(takeProfit, digits);
  const roundedRisk = Math.abs(roundedEntry - roundedStop);
  const roundedReward = Math.abs(roundedTarget - roundedEntry);
  const rr = roundedRisk > 0 ? roundedReward / roundedRisk : 0;
  const roundedRiskAtr = atrValue > 0 ? roundedRisk / atrValue : Infinity;
  // A higher-timeframe disagreement is a quality penalty by default, not an
  // automatic veto. Only a clearly strong opposing trend (ADX >= 24) blocks
  // the lower-timeframe setup; the opposing evidence still affects the score.
  const opposingHigherBias = side === 'buy' ? 'bearish' : 'bullish';
  const higherConflict = higher.some(x => x.relation === 'higher' &&
    x.bias === opposingHigherBias && x.trend === opposingHigherBias && x.adx >= 24);
  const opposingDominant = opposingScore > directionScore - 2;
  let reason = 'The setup passed the deterministic structure and risk filters.';
  if (!ready) reason = 'Market data failed freshness or completeness checks.';
  else if (directionScore < 4 || !Number.isFinite(directionScore)) reason = 'Directional evidence is not strong enough.';
  else if (opposingDominant) reason = 'Bullish and bearish evidence is too mixed.';
  else if (adxValue < 16) reason = 'ADX indicates weak directional movement.';
  else if (spreadAtr !== null && spreadAtr > 0.22) reason = 'Spread is too large relative to recent volatility.';
  else if (higherConflict) reason = 'A confirmed higher-timeframe trend conflicts with this setup.';
  else if (roundedRiskAtr < 0.8 || roundedRiskAtr > 2.5) reason = 'The structural stop distance is outside the 0.8–2.5 ATR risk band.';
  else if (rr < 1.5) reason = 'The nearest opposing structure leaves less than 1.5R reward.';
  const directionallyEligible = ready && directionScore >= 4 && !opposingDominant && adxValue >= 16 &&
    (spreadAtr === null || spreadAtr <= 0.22) && !higherConflict &&
    roundedRiskAtr >= 0.8 && roundedRiskAtr <= 2.5 && rr >= 1.5 &&
    roundedStop > 0 && roundedTarget > 0;
  const plan = {
    entry: roundedEntry,
    stopLoss: roundedStop,
    takeProfit: roundedTarget,
    rr: Number(rr.toFixed(2)),
    riskAtr: Number(roundedRiskAtr.toFixed(2)),
    spreadAtr: spreadAtr === null ? null : Number(spreadAtr.toFixed(3)),
  };
  const validation = validateTradePlan({
    side, plan, bid, ask, atrValue, digits: instrument.digits, supports, resistances,
  });
  const allowed = directionallyEligible && validation.valid;
  if (!validation.valid) reason = `Independent plan validation failed: ${validation.reasons[0]}`;
  return { ...plan, allowed, reason, validation };
}

export function buildAnalysisEvidence(args: {
  symbol: string; timeframe: EngineTF; quote: Quote; instrument: Instrument;
  candles: Candle[]; contexts: { tf: EngineTF; relation: 'higher' | 'lower'; candles: Candle[] }[];
  now?: number;
}): AnalysisEvidence {
  const now = args.now ?? Date.now();
  const { symbol, timeframe, quote, instrument } = args;
  const candles = completedCandles(args.candles, timeframe, now);
  const reasons: string[] = [];
  const quoteAge = now - quote.ts;
  const maxQuoteAge: Record<EngineTF, number> = {
    '15m': 20 * 60_000, '1h': 45 * 60_000, '4h': 2 * 60 * 60_000, '1d': 36 * 60 * 60_000,
  };
  if (!quote.live || quote.price <= 0) reasons.push('No valid live quote is available.');
  if (!Number.isFinite(quoteAge) || quoteAge < -60_000 || quoteAge > maxQuoteAge[timeframe]) {
    reasons.push('The market quote is stale for the selected timeframe.');
  }
  if (!(quote.bid > 0 && quote.ask > 0 && quote.ask >= quote.bid)) reasons.push('A valid bid/ask quote is unavailable.');
  if (candles.length < 80) reasons.push(`Only ${candles.length} completed candles are available; 80 are required.`);

  const lastCandle = tail(candles);
  const candleAge = lastCandle ? now - (lastCandle.t + TF_MS[timeframe]) : Infinity;
  const maxCandleAge = timeframe === '1d' ? 4 * TF_MS[timeframe] : 3 * TF_MS[timeframe];
  if (!lastCandle || candleAge < -60_000 || candleAge > maxCandleAge) reasons.push('The last completed candle is stale for the selected timeframe.');

  const closes = candles.map(c => c.c);
  const ema20 = tail(ema(closes, 20));
  const ema50 = tail(ema(closes, 50));
  const sma20 = mean(closes.slice(-20));
  const rsiValue = rsi(closes);
  const atrValue = atr(candles);
  const macdValue = macd(closes);
  const dmiValue = dmi(candles);
  const bb = bollinger(closes);
  const stoch = stochastic(candles);
  if (ema20 === null || ema50 === null || rsiValue === null || atrValue === null || dmiValue.adx === null) {
    reasons.push('There is not enough completed candle history to calculate the full indicator set.');
  }

  const atrSafe = atrValue && atrValue > 0 ? atrValue : Math.max(quote.price * 0.0001, instrument.pip);
  const quoteDeviationAtr = lastCandle ? Math.abs(quote.price - lastCandle.c) / atrSafe : Infinity;
  if (quoteDeviationAtr > 3) reasons.push('The live quote differs from the last closed candle by more than 3 ATR.');

  const trend: EngineBias = ema20 !== null && ema50 !== null && quote.price > ema20 && ema20 > ema50 ? 'bullish'
    : ema20 !== null && ema50 !== null && quote.price < ema20 && ema20 < ema50 ? 'bearish' : 'neutral';
  const swing = candles.length >= 40 ? swingStructure(candles) : 'neutral';
  const levelSet = findSwingLevels(candles, atrSafe, quote.price);
  const pattern = candlePattern(candles);
  const adxValue = dmiValue.adx ?? 0;
  const regime: AnalysisEvidence['structure']['regime'] = adxValue >= 22 ? 'trending' : adxValue >= 16 ? 'weak-trend' : 'ranging';

  const context = args.contexts.map(x => summarizeTimeframe(x.candles, x.tf, x.relation, now))
    .filter((x): x is TimeframeContext => x !== null);
  const higher = context.filter(x => x.relation === 'higher');
  const requiredHigher: Record<EngineTF, EngineTF[]> = {
    '15m': ['1h', '4h'], '1h': ['4h', '1d'], '4h': ['1d'], '1d': [],
  };
  if (requiredHigher[timeframe].length && !higher.length) {
    reasons.push('Higher-timeframe candles could not be loaded; directional confirmation is unavailable.');
  }
  const bullishHigher = higher.filter(x => x.bias === 'bullish').length;
  const bearishHigher = higher.filter(x => x.bias === 'bearish').length;
  const higherAligned = bullishHigher > 0 && bearishHigher === 0;
  const higherBearAligned = bearishHigher > 0 && bullishHigher === 0;

  const macdBull = macdValue.histogram > 0 && macdValue.histogram >= macdValue.previousHistogram;
  const macdBear = macdValue.histogram < 0 && macdValue.histogram <= macdValue.previousHistogram;
  const rsiBull = rsiValue !== null && rsiValue >= 52 && rsiValue <= 68;
  const rsiBear = rsiValue !== null && rsiValue >= 32 && rsiValue <= 48;
  const dmiBull = adxValue >= 18 && (dmiValue.plusDi ?? 0) > (dmiValue.minusDi ?? 0);
  const dmiBear = adxValue >= 18 && (dmiValue.minusDi ?? 0) > (dmiValue.plusDi ?? 0);
  const volumeValues = candles.slice(-20).map(c => c.v).filter(v => Number.isFinite(v) && v > 0);
  const volumeAvailable = volumeValues.length >= 10;
  const averageVolume = volumeAvailable ? mean(volumeValues) : null;
  const latestVolume = volumeAvailable && tail(candles).v > 0 ? tail(candles).v : null;
  const relativeVolume = latestVolume !== null && averageVolume && averageVolume > 0 ? latestVolume / averageVolume : null;
  const volumeConfirm = relativeVolume !== null && relativeVolume >= 1.2;

  const bullishCandle = /bullish/.test(pattern);
  const bearishCandle = /bearish/.test(pattern);
  const bullish = (trend === 'bullish' ? 2 : 0) + (macdBull ? 1 : 0) + (rsiBull ? 0.75 : 0) +
    (dmiBull ? 1 : 0) + (swing === 'bullish' ? 1.25 : 0) +
    Math.min(1.5, bullishHigher * 0.75) + (bullishCandle ? 0.4 : 0) +
    (volumeConfirm && quote.price > sma20 ? 0.25 : 0);
  const bearish = (trend === 'bearish' ? 2 : 0) + (macdBear ? 1 : 0) + (rsiBear ? 0.75 : 0) +
    (dmiBear ? 1 : 0) + (swing === 'bearish' ? 1.25 : 0) +
    Math.min(1.5, bearishHigher * 0.75) + (bearishCandle ? 0.4 : 0) +
    (volumeConfirm && quote.price < sma20 ? 0.25 : 0);
  const net = bullish - bearish;
  const higherPresent = higher.length > 0;
  const timeframeAligned = !higherPresent || (bullishHigher > 0 && bearishHigher === 0) || (bearishHigher > 0 && bullishHigher === 0);
  const dominantBias = bullish >= bearish ? 'bullish' : 'bearish';
  const opposingHigher = higher.some(x => x.relation === 'higher' && x.bias === (dominantBias === 'bullish' ? 'bearish' : 'bullish'));
  const strongOpposingHigher = higher.some(x => x.relation === 'higher' &&
    x.bias === (dominantBias === 'bullish' ? 'bearish' : 'bullish') && x.trend === x.bias && x.adx >= 24);
  const quality = clamp(Math.round(45 + Math.max(bullish, bearish) * 7 + Math.abs(net) * 2 +
    Math.min(12, Math.max(0, adxValue - 15) * 0.45) + (timeframeAligned && higherPresent ? 5 : 0) -
    (opposingHigher ? 6 : 0) - (strongOpposingHigher ? 4 : 0)), 0, 95);

  const spread = quote.ask - quote.bid;
  const spreadAtr = atrSafe > 0 ? spread / atrSafe : null;
  if (spreadAtr !== null && spreadAtr > 0.22) reasons.push('Spread exceeds 22% of ATR.');
  const dataReady = reasons.length === 0;
  const buy = createPlan({
    side: 'buy', instrument, price: quote.price, bid: quote.bid, ask: quote.ask, atrValue: atrSafe,
    supports: levelSet.support, resistances: levelSet.resistance, spreadAtr, ready: dataReady,
    directionScore: bullish, opposingScore: bearish, adxValue, higher: context,
  });
  const sell = createPlan({
    side: 'sell', instrument, price: quote.price, bid: quote.bid, ask: quote.ask, atrValue: atrSafe,
    supports: levelSet.support, resistances: levelSet.resistance, spreadAtr, ready: dataReady,
    directionScore: bearish, opposingScore: bullish, adxValue, higher: context,
  });

  const lastClosed = lastCandle ?? { t: 0, o: 0, h: 0, l: 0, c: quote.price, v: 0 };
  const sample = candles.slice(-80).map(c => [c.t, c.o, c.h, c.l, c.c, c.v || 0]);
  return {
    version: 2, symbol, timeframe, generatedAt: now,
    instrument: { digits: instrument.digits, pip: instrument.pip },
    quote: {
      price: quote.price, bid: quote.bid, ask: quote.ask, ageMs: quoteAge,
      source: quote.provider || 'unknown', spread, spreadAtr,
      change24h: Number.isFinite(quote.change) ? quote.change : 0,
    },
    candles: {
      bars: candles.length, lastClosedAt: lastClosed.t, ageMs: candleAge, latestClose: lastClosed.c,
      quoteDeviationAtr: Number.isFinite(quoteDeviationAtr) ? Number(quoteDeviationAtr.toFixed(2)) : 999,
      sample,
    },
    indicators: {
      rsi14: Number((rsiValue ?? 50).toFixed(2)),
      ema20: Number((ema20 ?? quote.price).toFixed(instrument.digits)),
      ema50: Number((ema50 ?? quote.price).toFixed(instrument.digits)),
      sma20: Number(sma20.toFixed(instrument.digits)),
      macd: macdValue,
      atr14: Number(atrSafe.toFixed(instrument.digits)),
      adx14: Number(adxValue.toFixed(2)),
      plusDi: Number((dmiValue.plusDi ?? 0).toFixed(2)),
      minusDi: Number((dmiValue.minusDi ?? 0).toFixed(2)),
      bollinger: {
        upper: roundTo(bb.upper, instrument.digits), middle: roundTo(bb.middle, instrument.digits),
        lower: roundTo(bb.lower, instrument.digits), percentB: Number(bb.percentB.toFixed(3)),
        bandwidthPct: Number(bb.bandwidthPct.toFixed(3)),
      },
      stochastic: { k: Number(stoch.k.toFixed(2)), d: Number(stoch.d.toFixed(2)) },
      volume: { available: volumeAvailable, latest: latestVolume, average20: averageVolume, relative: relativeVolume },
      factors: [
        { label: 'EMA trend (20/50)', detail: trend === 'bullish' ? 'Price > EMA20 > EMA50' : trend === 'bearish' ? 'Price < EMA20 < EMA50' : 'Moving averages are mixed', verdict: trend === 'bullish' ? 'up' : trend === 'bearish' ? 'down' : 'flat' },
        { label: 'RSI (14)', detail: rsiValue === null ? 'Unavailable' : rsiValue.toFixed(1), verdict: rsiBull ? 'up' : rsiBear ? 'down' : 'flat' },
        { label: 'MACD (12/26/9)', detail: macdBull ? 'Positive and rising histogram' : macdBear ? 'Negative and falling histogram' : 'Mixed momentum', verdict: macdBull ? 'up' : macdBear ? 'down' : 'flat' },
        { label: 'ADX / DMI (14)', detail: `ADX ${adxValue.toFixed(1)} · +DI ${(dmiValue.plusDi ?? 0).toFixed(1)} / -DI ${(dmiValue.minusDi ?? 0).toFixed(1)}`, verdict: dmiBull ? 'up' : dmiBear ? 'down' : 'flat' },
        { label: 'Bollinger (20,2)', detail: `%B ${bb.percentB.toFixed(2)} · width ${bb.bandwidthPct.toFixed(2)}%`, verdict: bb.percentB > 0.85 ? 'up' : bb.percentB < 0.15 ? 'down' : 'flat' },
        { label: 'Stochastic (14,3)', detail: `K ${stoch.k.toFixed(1)} / D ${stoch.d.toFixed(1)}`, verdict: stoch.k > stoch.d && stoch.k < 80 ? 'up' : stoch.k < stoch.d && stoch.k > 20 ? 'down' : 'flat' },
        ...(volumeAvailable ? [{
          label: 'Volume vs 20-bar average',
          detail: relativeVolume === null ? 'Unavailable' : `${relativeVolume.toFixed(2)}× average`,
          verdict: volumeConfirm && tail(candles).c > tail(candles).o ? 'up' as const
            : volumeConfirm && tail(candles).c < tail(candles).o ? 'down' as const : 'flat' as const,
        }] : []),
      ],
    },
    structure: {
      trend, swing, regime, support: levelSet.support, resistance: levelSet.resistance,
      recentHigh: Math.max(...candles.slice(-40).map(c => c.h)),
      recentLow: Math.min(...candles.slice(-40).map(c => c.l)),
      lastPattern: pattern,
    },
    multiTimeframe: context,
    scoring: {
      bullish: Number(bullish.toFixed(2)), bearish: Number(bearish.toFixed(2)), net: Number(net.toFixed(2)),
      quality, adxTrendConfirmed: adxValue >= 16, timeframeAligned,
    },
    eligibility: { buy, sell },
    dataQuality: { ready: dataReady, reasons },
  };
}
