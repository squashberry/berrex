import { createStore } from './create';

export type ChartType = 'candles' | 'hollow' | 'ha' | 'bars' | 'line' | 'area';
export type TFId = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';

export const OVERLAYS = [
  { id: 'sma20', label: 'SMA 20', sub: 'Simple moving average', color: '#F59E0B' },
  { id: 'sma50', label: 'SMA 50', sub: 'Medium trend', color: '#3B82F6' },
  { id: 'sma200', label: 'SMA 200', sub: 'Long trend', color: '#8B5CF6' },
  { id: 'ema12', label: 'EMA 12', sub: 'Fast exponential average', color: '#EC4899' },
  { id: 'ema26', label: 'EMA 26', sub: 'Slow exponential average', color: '#14B8A6' },
  { id: 'bb', label: 'Bollinger Bands', sub: '20 period, 2 deviations', color: '#6366F1' },
  { id: 'vwap', label: 'VWAP', sub: 'Needs volume data', color: '#EF4444' },
  { id: 'sr', label: 'Support / Resistance', sub: 'Auto swing levels', color: '#64748B' },
] as const;
export const PANES = [
  { id: 'vol', label: 'Volume', sub: 'Needs volume data', color: '#94A3B8' },
  { id: 'rsi', label: 'RSI (14)', sub: 'Overbought / oversold', color: '#8B5CF6' },
  { id: 'macd', label: 'MACD (12,26,9)', sub: 'Momentum and crossovers', color: '#3B82F6' },
  { id: 'stoch', label: 'Stochastic (14,3)', sub: 'Range position', color: '#F59E0B' },
  { id: 'atr', label: 'ATR (14)', sub: 'Volatility', color: '#14B8A6' },
] as const;
export type IndId = (typeof OVERLAYS)[number]['id'] | (typeof PANES)[number]['id'];

export type ChartPrefs = {
  type: ChartType;
  tf: TFId;
  inds: IndId[];
  grid: boolean;
  lastLine: boolean;
  bidAsk: boolean;
  dayRange: boolean;
  showAlerts: boolean;
  showTrades: boolean;
  lines: Record<string, number[]>;
};
export const chartPrefs = createStore<ChartPrefs>('chart', {
  type: 'candles', tf: '15m', inds: ['sma20', 'vol'],
  grid: true, lastLine: true, bidAsk: false, dayRange: false, showAlerts: true, showTrades: true, lines: {},
});
export const useChartPrefs = () => chartPrefs.use();
export const setChart = (p: Partial<ChartPrefs>) => chartPrefs.set(p);
export const toggleInd = (id: IndId) => chartPrefs.set(s => ({ inds: s.inds.includes(id) ? s.inds.filter(x => x !== id) : [...s.inds, id] }));
export const addLine = (sym: string, price: number) => chartPrefs.set(s => ({ lines: { ...s.lines, [sym]: [...(s.lines[sym] ?? []), price].slice(-12) } }));
export const removeLine = (sym: string, price: number) => chartPrefs.set(s => ({ lines: { ...s.lines, [sym]: (s.lines[sym] ?? []).filter(p => p !== price) } }));
export const clearLines = (sym: string) => chartPrefs.set(s => ({ lines: { ...s.lines, [sym]: [] } }));
