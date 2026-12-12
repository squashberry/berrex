import { useMemo } from 'react';
import { useMarket } from '../engine/market';
import { BY_SYM, type Cat } from '../engine/instruments';
import { useSettings } from './settings';

export const CAT_COLOR: Record<Cat, string> = { forex: '#2B59FF', crypto: '#F7931A', metals: '#FFDD2A', stocks: '#22B04B', etfs: '#477D83', indices: '#5778A8', commodities: '#A87942', synthetics: '#2563EB' };

export function usePortfolio() {
  const { holdings } = useSettings();
  const { quotes } = useMarket();
  return useMemo(() => {
    let value = 0, cost = 0, open = 0;
    const byCat: Record<string, number> = {};
    const rows = holdings.map(h => {
      const q = quotes[h.sym];
      const v = h.qty * q.price;
      value += v; cost += h.qty * h.avg; open += h.qty * q.open24;
      byCat[BY_SYM[h.sym].cat] = (byCat[BY_SYM[h.sym].cat] ?? 0) + v;
      return { ...h, price: q.price, value: v, pnl: v - h.qty * h.avg, pnlPct: (q.price / h.avg - 1) * 100, dayPct: q.change };
    });
    const len = 48;
    const series = Array.from({ length: len }, (_, i) => ({ t: i, v: holdings.reduce((a, h) => a + h.qty * (quotes[h.sym].spark[i] ?? quotes[h.sym].price), 0) }));
    return { rows, value, cost, pnl: value - cost, pnlPct: cost ? (value / cost - 1) * 100 : 0, day: value - open, dayPct: open ? (value / open - 1) * 100 : 0, byCat, series, empty: !holdings.length };
  }, [holdings, quotes]);
}
