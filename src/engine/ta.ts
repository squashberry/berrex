import type { Candle } from './market';
import { BY_SYM } from './instruments';

export const sma = (v: number[], n: number) => v.length < n ? null : v.slice(-n).reduce((a, b) => a + b, 0) / n;
export function emaSeries(v: number[], n: number) {
  const k = 2 / (n + 1); const out: number[] = []; let p = v[0];
  v.forEach((x, i) => { p = i === 0 ? x : (x - p) * k + p; out.push(p); });
  return out;
}
export function rsi(v: number[], n = 14) {
  if (v.length <= n) return 50;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = v[i] - v[i - 1]; g += Math.max(d, 0); l += Math.max(-d, 0); }
  g /= n; l /= n;
  for (let i = n + 1; i < v.length; i++) { const d = v[i] - v[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
export function macd(v: number[]) {
  const f = emaSeries(v, 12), s = emaSeries(v, 26);
  const line = f.map((x, i) => x - s[i]);
  const sig = emaSeries(line, 9);
  return { line: line.at(-1) ?? 0, signal: sig.at(-1) ?? 0, hist: (line.at(-1) ?? 0) - (sig.at(-1) ?? 0) };
}
export function atr(c: Candle[], n = 14) {
  if (c.length < 2) return 0;
  const tr = c.map((x, i) => i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - c[i - 1].c), Math.abs(x.l - c[i - 1].c)));
  return tr.slice(-n).reduce((a, b) => a + b, 0) / Math.min(n, tr.length);
}

export type Signal = 'Strong Buy' | 'Buy' | 'Neutral' | 'Sell' | 'Strong Sell';
export type TA = {
  rsi: number; macd: ReturnType<typeof macd>; sma20: number | null; sma50: number | null; ema12: number; atr: number;
  score: number; signal: Signal; rows: { name: string; value: string; verdict: 'buy' | 'sell' | 'neutral' }[];
};

export function analyse(sym: string, candles: Candle[]): TA {
  const closes = candles.map(c => c.c);
  const last = closes.at(-1) ?? 0;
  const d = BY_SYM[sym]?.digits ?? 2;
  const r = rsi(closes), m = macd(closes), s20 = sma(closes, 20), s50 = sma(closes, 50), e12 = emaSeries(closes, 12).at(-1) ?? last;
  const rows: TA['rows'] = [];
  let score = 0;
  const add = (name: string, value: string, v: 'buy' | 'sell' | 'neutral') => { rows.push({ name, value, verdict: v }); score += v === 'buy' ? 1 : v === 'sell' ? -1 : 0; };
  add('RSI (14)', r.toFixed(1), r < 32 ? 'buy' : r > 68 ? 'sell' : 'neutral');
  add('MACD (12,26,9)', m.hist >= 0 ? 'Bullish' : 'Bearish', m.hist > 0 ? 'buy' : m.hist < 0 ? 'sell' : 'neutral');
  if (s20) add('SMA 20', s20.toFixed(d), last > s20 ? 'buy' : 'sell');
  if (s50) add('SMA 50', s50.toFixed(d), last > s50 ? 'buy' : 'sell');
  add('EMA 12', e12.toFixed(d), last > e12 ? 'buy' : 'sell');
  if (s20 && s50) add('Trend (20/50)', s20 > s50 ? 'Up' : 'Down', s20 > s50 ? 'buy' : 'sell');
  const norm = score / rows.length;
  const signal: Signal = norm > 0.55 ? 'Strong Buy' : norm > 0.15 ? 'Buy' : norm < -0.55 ? 'Strong Sell' : norm < -0.15 ? 'Sell' : 'Neutral';
  return { rsi: r, macd: m, sma20: s20, sma50: s50, ema12: e12, atr: atr(candles), score: norm, signal, rows };
}

export function insight(sym: string, ta: TA, change: number): string {
  const i = BY_SYM[sym];
  const mood = ta.score > 0.15 ? 'constructive' : ta.score < -0.15 ? 'defensive' : 'balanced';
  const mom = ta.macd.hist >= 0 ? 'momentum is leaning up' : 'momentum is leaning down';
  const rs = ta.rsi > 68 ? 'RSI is stretched, so a pause or pullback would not be unusual' : ta.rsi < 32 ? 'RSI is washed out, which often precedes a bounce' : 'RSI sits in a healthy middle zone';
  const vol = ta.atr > 0 ? ` Average candle range is ${ta.atr.toFixed(i.digits)}, so size stops with that in mind.` : '';
  return `${i.name} (${sym}) looks ${mood} after a ${change >= 0 ? 'gain' : 'drop'} of ${Math.abs(change).toFixed(2)}% on the day. ${mom[0].toUpperCase() + mom.slice(1)} and ${rs}.${vol} This is a rules-based read of simulated prices, not advice.`;
}
