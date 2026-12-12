import { useMemo, useState } from 'react';
import { AiEntry } from './Analyse';
import { Icon } from '../lib/icons';
import { AssetIcon, Delta, LivePrice, PageHeader, Segmented, Chips, Stat, Button, SectionHead } from '../ui/kit';
import { AreaChart, CandleChart, ChartLoader, Gauge } from '../ui/charts';
import { BY_SYM } from '../engine/instruments';
import { getCandles, getSeries, rangeTimeframe, useCandlesState, RANGES, useQuote, fmtPrice, type Range, type TF } from '../engine/market';
import { analyse, insight } from '../engine/ta';
import { stories } from '../engine/content';
import { nav } from '../store/nav';
import { useSettings, toggleWatch } from '../store/settings';
import { market } from '../engine/market';
import { compact, usd, pct, ago } from '../lib/fmt';

export function axisLabels(series: { t: number }[], range: Range | string) {
  const n = 7;
  const idx = Array.from({ length: n }, (_, i) => Math.round((i * (series.length - 1)) / (n - 1)));
  return idx.map(i => {
    const d = new Date(series[i].t);
    return { i, label: range === '1D' ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : range === '1W' ? d.toLocaleDateString('en-US', { weekday: 'short' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) };
  });
}

export function PriceChart({ sym, demo = false }: { sym: string; demo?: boolean }) {
  const [mode, setMode] = useState<'line' | 'candles'>(demo ? 'candles' : 'line');
  const [range, setRange] = useState<Range>('1W');
  const [tf, setTf] = useState<TF>('15m');
  const [scrub, setScrub] = useState<{ t: number; v: number } | null>(null);
  const q = useQuote(sym);
  const i = BY_SYM[sym];
  const series = getSeries(sym, range);
  const candles = mode === 'candles' ? getCandles(sym, tf, 120) : null;
  const loaded = useCandlesState(sym, mode === 'line' ? rangeTimeframe(range) : tf) === 'ready';
  const first = series[0].v;
  const up = q.price >= first;
  const labels = axisLabels(series, range);
  const scrubIdx = scrub ? series.findIndex(s => s.t === scrub.t) : series.length - 1;
  const active = labels.reduce((best, l) => Math.abs(l.i - scrubIdx) < Math.abs(best.i - scrubIdx) ? l : best, labels[0]);
  return (
    <div className="chart-block">
      <div className="chart-bar">
        <Segmented compact value={mode} onChange={setMode} options={[{ id: 'line', label: <Icon name="line" size={17} sw={2.2} /> }, { id: 'candles', label: <Icon name="candle" size={17} sw={2.2} /> }]} />
        <small className={up ? 'up' : 'down'}>{mode === 'line' ? (loaded ? `${pct((q.price / first - 1) * 100)} in ${range}` : `${range} range`) : `${i.cat === 'forex' ? 'Pip' : 'Tick'} ${i.pip}`}</small>
        <button className="pill-btn dark" onClick={() => nav.push('chart', { sym })}><Icon name="candle" size={14} sw={2.4} /> Full chart</button>
      </div>
      {mode === 'line' ? (
        <>
          {loaded ? (
            <>
              <AreaChart series={series.map((s, k) => (k === series.length - 1 ? { ...s, v: q.price } : s))} up={up} fmt={n => (i.cat === 'forex' ? '' : '$') + fmtPrice(sym, n)} onScrub={setScrub} />
              <div className="axis-row">{labels.map(l => <span key={l.i} className={l.i === active.i ? 'on' : ''}>{l.label}</span>)}</div>
            </>
          ) : <ChartLoader height={256} sub={`${sym} · ${range}`} />}
          <Chips options={RANGES.map(r => ({ id: r, label: r }))} value={range} onChange={setRange} />
        </>
      ) : (
        <>
          {loaded && candles ? <CandleChart candles={candles} digits={i.digits} /> : <ChartLoader height={256} sub={`${sym} · ${tf === '1d' ? '1D' : tf}`} />}
          <Chips options={(['1m', '5m', '15m', '1h', '4h', '1d'] as TF[]).map(t => ({ id: t, label: t === '1d' ? '1D' : t }))} value={tf} onChange={setTf} />
        </>
      )}
    </div>
  );
}

export function TechCard({ sym }: { sym: string }) {
  const q = useQuote(sym);
  const [open, setOpen] = useState(false);
  const ta = useMemo(() => analyse(sym, getCandles(sym, '1h', 120)), [sym, Math.round(q.price * 1000)]);
  return (
    <section className="card tech-card">
      <div className="tech-head"><div><b>Technical read</b><small>1H candles · 6 indicators</small></div><span className={`tag ${ta.score > 0.15 ? 'high-up' : ta.score < -0.15 ? 'high-down' : 'low'}`}>{ta.signal}</span></div>
      <Gauge value={ta.score} label={ta.signal} />
      <button className="expander" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Hide indicators' : 'Show indicators'}<Icon name="chevD" size={16} sw={2.6} /></button>
      {open && <div className="tech-rows">{ta.rows.map(r => <div key={r.name}><span>{r.name}</span><b>{r.value}</b><i className={`verdict ${r.verdict}`}>{r.verdict}</i></div>)}</div>}
      <p className="insight-text"><Icon name="sparkle" size={15} /> {insight(sym, ta, q.change)}</p>
    </section>
  );
}

export function Asset({ params }: { params: { sym: string } }) {
  const sym = params.sym;
  const i = BY_SYM[sym];
  const q = useQuote(sym);
  const s = useSettings();
  const watched = s.watch.includes(sym);
  const holding = s.holdings.find(h => h.sym === sym);
  const alerts = s.alerts.filter(a => a.sym === sym && !a.firedAt);

  const related = useMemo(() => stories(market.get().quotes).filter(x => x.sym === sym).slice(0, 1), [sym]);
  const vol = useMemo(() => getCandles(sym, '1h', 24).reduce((a, c) => a + c.v, 0) * (i.simulated ? 1 : i.cat === 'forex' ? 1800 : i.cat === 'crypto' ? 900 : 260), [sym]);
  const spreadPips = (q.ask - q.bid) / i.pip;
  return (
    <div className="page-scroll with-bar">
      <PageHeader title={i.name} sub={`${sym} · ${i.cat}`} right={
        <button className={watched ? 'circle-btn on' : 'circle-btn'} onClick={() => { if (nav.requireAuth('your watchlist')) toggleWatch(sym); }} aria-label="Toggle watchlist" aria-pressed={watched}><Icon name="star" size={20} fill={watched ? 'currentColor' : 'none'} /></button>} />
      <div className="asset-layout">
      <div className="asset-main">
      <section className="asset-hero">
        <AssetIcon sym={sym} size={52} />
        <div className="ah-price"><small>Current price</small><b><LivePrice sym={sym} dollar={i.cat !== 'forex'} size={34} /></b></div>
        <Delta v={q.change} big />
      </section>

      <PriceChart sym={sym} />
      </div>
      <div className="asset-side">

      <SectionHead title="Statistics" sub={i.simulated ? 'BerreX synthetic market data' : i.source === 'Deriv' ? 'Live prices from Deriv' : 'Live indicative quotes'} />
      <div className="stat-grid">
        <Stat label={i.source === 'Deriv' ? 'First observed' : 'Day open'} value={fmtPrice(sym, q.open24)} />
        <Stat label={i.source === 'Deriv' ? 'Volume' : i.simulated ? 'Synthetic volume' : 'Volume'} value={i.source === 'Deriv' ? 'Not provided' : i.simulated ? `${compact(vol)} BRX` : compact(vol)} />
        <Stat label={i.source === 'Deriv' ? 'Observed high' : 'Day high'} value={fmtPrice(sym, q.high24)} tone="up" />
        <Stat label={i.source === 'Deriv' ? 'Observed low' : 'Day low'} value={fmtPrice(sym, q.low24)} tone="down" />
        <Stat label="Spread" value={i.source === 'Deriv' ? 'Not provided' : `${spreadPips.toFixed(1)} ${i.cat === 'forex' ? 'pips' : 'pts'}`} />
        <Stat label={i.source === 'Deriv' ? 'Source' : i.simulated ? 'Market model' : i.mcap ? 'Market cap' : 'Contract'} value={i.source === 'Deriv' ? 'Deriv' : i.simulated ? 'BerreX synthetic market' : i.mcap ?? `${i.lotSize.toLocaleString()} ${i.base}`} />
      </div>

      <AiEntry sym={sym} />
      <TechCard sym={sym} />

      {holding && (
        <section className="card hold-card">
          <div><small>Your position</small><b>{holding.qty} {i.base}</b></div>
          <div><small>Value</small><b>{usd(holding.qty * q.price)}</b></div>
          <div><small>P/L</small><b className={q.price >= holding.avg ? 'up' : 'down'}>{pct((q.price / holding.avg - 1) * 100)}</b></div>
          <button className="pill-btn" onClick={() => nav.sheet('holding', { id: holding.id })}>Edit</button>
        </section>
      )}

      <SectionHead title="Alerts" action="New alert" onAction={() => nav.sheet('alert', { sym })} />
      <div className="chip-wrap">
        {alerts.length ? alerts.map(a => <button key={a.id} className="chip on" onClick={() => nav.sheet('alert', { sym, id: a.id })}><Icon name="bell" size={14} /> {a.cond === 'above' ? '≥' : '≤'} {fmtPrice(sym, a.price)}</button>) : <small className="muted">No active alerts for {sym}.</small>}
      </div>

      {related.length > 0 && (<>
        <SectionHead title="In the news" />
        <div className="list card-list">{related.map(n => <button key={n.id} className="news-row" onClick={() => nav.sheet('news', { id: n.id })}><span className="news-ico"><Icon name="news" size={20} /></span><span><b>{n.title}</b><small>{n.tag} · {ago(Date.now() - n.mins * 60000)}</small></span></button>)}</div>
      </>)}

      <div className="split-btns">
        <Button kind="soft" icon="rocket" full onClick={() => { nav.switchMode('demo'); window.setTimeout(() => nav.push('dasset', { sym }), 1350); }}>Practice in demo</Button>
        <Button kind="soft" icon="swap" full onClick={() => nav.push('compare', { a: sym })}>Compare</Button>
      </div>
      </div>
      </div>
      <p className="fine">{i.simulated ? 'BRX is a BerreX-only synthetic asset. Its price, historical candles and displayed volume are generated internally; they do not represent real exchange prices, trading volume or liquidity. Buy and Sell open a trade plan only. BRX is not a blockchain token or externally tradable cryptocurrency.' : i.source === 'Deriv' ? 'Live synthetic-index prices and historical candles are supplied by Deriv. BerreX provides charting and analysis only; Buy and Sell do not place orders with Deriv. Volume and spread are not supplied in this public feed.' : 'Indicative live market prices. Demo trades use virtual money. Not investment advice.'}</p>

      <div className="action-bar">
        <button className="act sell" onClick={() => nav.push('trade', { sym, side: 'sell' })}><Icon name="down" size={20} sw={3} /><span>Sell<small>{fmtPrice(sym, q.bid)}</small></span></button>
        <button className="act buy" onClick={() => nav.push('trade', { sym, side: 'buy' })}><Icon name="up" size={20} sw={3} /><span>Buy<small>{fmtPrice(sym, q.ask)}</small></span></button>
      </div>
    </div>
  );
}
