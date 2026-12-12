import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Chips, Delta, Empty, LivePrice, PageHeader, Toggle, Button } from '../ui/kit';
import { ProChart, type ChartLine } from '../ui/ProChart';
import { ChartLoader } from '../ui/charts';
import { Icon } from '../lib/icons';
import { BY_SYM } from '../engine/instruments';
import { getCandles, loadCandles, useQuote, type TF } from '../engine/market';
import { OVERLAYS, PANES, addLine, chartPrefs, clearLines, removeLine, setChart, toggleInd, useChartPrefs, type ChartType, type TFId } from '../store/chartPrefs';
import { aiState } from '../engine/ai';
import { nav, useNav } from '../store/nav';
import { demo } from '../store/demo';
import { useSettings } from '../store/settings';
import { toast } from '../store/toast';
import { SheetHead } from '../sheets/Sheets';
import { fmtPrice } from '../engine/market';

const TFS: { id: TFId; label: string }[] = [
  { id: '1m', label: '1m' }, { id: '5m', label: '5m' }, { id: '15m', label: '15m' }, { id: '1h', label: '1H' }, { id: '4h', label: '4H' }, { id: '1d', label: '1D' },
];

export function ChartPage({ params }: { params: { sym: string } }) {
  const sym = params.sym, i = BY_SYM[sym];
  const prefs = useChartPrefs();
  const q = useQuote(sym);
  const { mode } = useNav();
  const s = useSettings();
  const d = demo.use();
  const [draw, setDraw] = useState(false);
  const tf = prefs.tf as TF;
  const candles = getCandles(sym, tf, 300);
  const ready = i.simulated ? candles.length > 0 : candles.length > 1;
  const [err, setErr] = useState('');

  // External instruments load provider history. BRX candles are generated
  // locally, so they need no fetch, retry loop or Cloudflare request.
  useEffect(() => {
    if (i.simulated) { setErr(''); return; }
    let alive = true;
    const go = () => loadCandles(sym, tf, 300).then(() => alive && setErr('')).catch(e => alive && setErr(e instanceof Error ? e.message : 'Chart data unavailable'));
    void go();
    const t = window.setInterval(() => { if (!document.hidden && getCandles(sym, tf, 300).length <= 1) void go(); }, 8000);
    return () => { alive = false; window.clearInterval(t); };
  }, [sym, tf]);

  const lines = useMemo<ChartLine[]>(() => {
    const out: ChartLine[] = [];
    (prefs.lines[sym] ?? []).forEach(p => out.push({ price: p, label: 'Line', tone: 'user' }));
    if (prefs.showAlerts) s.alerts.filter(a => a.sym === sym && !a.firedAt).forEach(a => out.push({ price: a.price, label: `Alert ${a.cond === 'above' ? '≥' : '≤'}`, tone: 'alert' }));
    if (prefs.showTrades) {
      d.positions.filter(p => p.sym === sym).forEach(p => {
        out.push({ price: p.entry, label: `${p.side === 'buy' ? 'BUY' : 'SELL'} ${p.size}`, tone: 'entry' });
        if (p.sl) out.push({ price: p.sl, label: 'SL', tone: 'sl' });
        if (p.tp) out.push({ price: p.tp, label: 'TP', tone: 'tp' });
      });
      d.pending.filter(p => p.sym === sym).forEach(p => out.push({ price: p.price, label: `${p.type.toUpperCase()} ${p.side}`, tone: 'entry' }));
      const h = s.holdings.find(x => x.sym === sym); if (h && mode === 'main') out.push({ price: h.avg, label: 'Avg cost', tone: 'entry' });
    }
    if (prefs.bidAsk && q?.live) { out.push({ price: q.bid, label: 'Bid', tone: 'bid' }); out.push({ price: q.ask, label: 'Ask', tone: 'ask' }); }
    return out;
  }, [prefs.lines, prefs.showAlerts, prefs.showTrades, prefs.bidAsk, sym, s.alerts, s.holdings, d.positions, d.pending, q?.bid, q?.ask, mode]);

  const trade = (side: 'buy' | 'sell') => (mode === 'demo' ? nav.sheet('dorder', { sym, side }) : nav.push('trade', { sym, side }));
  const typeIcon = prefs.type === 'line' || prefs.type === 'area' ? 'line' : 'candle';

  return (
    <div className="chart-page">
      <PageHeader title={<span className="cp-title">{sym}</span>} sub={<span className="cp-sub"><LivePrice sym={sym} dollar={i.cat !== 'forex'} size={13} /> <Delta v={q.change} plain /></span>}
        right={<button className="circle-btn" onClick={() => nav.sheet('chartset', { sym })} aria-label="Chart settings"><Icon name="sliders" size={19} /></button>} />

      <div className="cp-toolbar">
        <Chips value={prefs.tf} onChange={(v: TFId) => setChart({ tf: v })} options={TFS} />
      </div>
      <div className="cp-tools">
        <button className="cp-tool" onClick={() => nav.sheet('chartset', { sym })}><Icon name={typeIcon} size={17} sw={2.2} /><span>{TYPE_LABEL[prefs.type]}</span></button>
        <button className="cp-tool" onClick={() => nav.sheet('indicators', { sym })}><Icon name="layers" size={17} sw={2.2} /><span>Indicators</span>{prefs.inds.length > 0 && <i>{prefs.inds.length}</i>}</button>
        <button className={draw ? 'cp-tool on' : 'cp-tool'} onClick={() => setDraw(v => !v)} aria-pressed={draw}><Icon name="edit" size={17} sw={2.2} /><span>Line</span></button>
        <button className="cp-tool ai" onClick={() => { aiState.set({ sym, tf: (['15m', '1h', '4h', '1d'] as const).includes(prefs.tf as any) ? (prefs.tf as any) : '15m' }); nav.push('analyse', { sym }); }}><Icon name="sparkle" size={16} sw={2.4} /><span>AI</span></button>
      </div>

      <div className="cp-body card">
        {ready ? (
          <ProChart candles={candles} digits={i.digits} tf={prefs.tf} prefs={prefs} lines={lines} drawMode={draw}
            onDraw={p => { addLine(sym, p); setDraw(false); toast.push({ title: 'Line added', body: fmtPrice(sym, p), tone: 'ok', icon: 'check' }); }} />
        ) : (
          <div className="cp-loading">
            {err ? <Empty icon="info" title="Chart data unavailable" text={`${err}. Retrying automatically.`} /> : <ChartLoader label="Loading chart" sub={`${sym} · ${TFS.find(t => t.id === prefs.tf)!.label}`} height={300} />}
          </div>
        )}
      </div>
      <p className="cp-note">Tap a candle to inspect · hold and drag for crosshair · pinch to zoom · drag to scroll</p>

      <div className="action-bar cp-bar">
        <button className="act sell" onClick={() => trade('sell')}><Icon name="down" size={20} sw={3} /><span>Sell<small>{q?.live ? fmtPrice(sym, q.bid) : '–'}</small></span></button>
        <button className="act buy" onClick={() => trade('buy')}><Icon name="up" size={20} sw={3} /><span>Buy<small>{q?.live ? fmtPrice(sym, q.ask) : '–'}</small></span></button>
      </div>
    </div>
  );
}
const TYPE_LABEL: Record<ChartType, string> = { candles: 'Candles', hollow: 'Hollow', ha: 'Heikin Ashi', bars: 'Bars', line: 'Line', area: 'Area' };

/* ───────── Indicators sheet ───────── */
export function IndicatorsSheet({ params, close }: { params: { sym: string }; close: () => void }) {
  const prefs = useChartPrefs();
  const hasVol = getCandles(params.sym, prefs.tf as TF, 300).some(c => c.v > 0);
  const Row = ({ id, label, sub, color, disabled }: { id: any; label: string; sub: string; color: string; disabled?: boolean }) => (
    <div className={`ind-row ${disabled ? 'off' : ''}`}>
      <i style={{ background: color }} /><span><b>{label}</b><small>{disabled ? 'No volume data for this market' : sub}</small></span>
      <Toggle on={prefs.inds.includes(id)} onChange={() => toggleInd(id)} label={label} />
    </div>
  );
  return (
    <div className="sheet-body">
      <SheetHead title="Indicators" sub={`${prefs.inds.length} active`} onClose={close}
        right={prefs.inds.length > 0 ? <button className="link-btn" onClick={() => setChart({ inds: [] })}>Clear</button> : undefined} />
      <h3 className="group-title">On the chart</h3>
      <div className="card ind-list">{OVERLAYS.map(o => <Row key={o.id} {...o} disabled={o.id === 'vwap' && !hasVol} />)}</div>
      <h3 className="group-title">Panels below</h3>
      <div className="card ind-list">{PANES.map(o => <Row key={o.id} {...o} disabled={o.id === 'vol' && !hasVol} />)}</div>
      <div className="split-btns">
        <Button kind="soft" full onClick={() => setChart({ inds: ['sma20', 'sma50', 'rsi'] })}>Trend + RSI</Button>
        <Button kind="soft" full onClick={() => setChart({ inds: ['bb', 'macd', 'sr'] })}>Bands + MACD</Button>
      </div>
    </div>
  );
}

/* ───────── Chart settings sheet ───────── */
const Thumb = ({ t }: { t: ChartType }) => {
  const g = (c: ReactNode) => <svg viewBox="0 0 48 30" width="44" height="28" aria-hidden="true">{c}</svg>;
  const U = 'var(--up)', D = 'var(--down)';
  if (t === 'line') return g(<path d="M3 22 L13 14 L22 19 L33 8 L45 12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />);
  if (t === 'area') return g(<><path d="M3 22 L13 14 L22 19 L33 8 L45 12 V28 H3Z" fill="currentColor" opacity=".18" /><path d="M3 22 L13 14 L22 19 L33 8 L45 12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></>);
  if (t === 'bars') return g(<g strokeWidth="2.4" strokeLinecap="round"><path d="M10 6V24M6 11H10M10 19H14" stroke={U} /><path d="M24 4V22M20 8H24M24 17H28" stroke={D} /><path d="M38 9V27M34 14H38M38 22H42" stroke={U} /></g>);
  const hollow = t === 'hollow';
  return g(<g strokeWidth="1.6"><path d="M10 4V26" stroke={U} /><rect x="6" y="9" width="8" height="12" rx="2" fill={hollow ? 'none' : U} stroke={U} /><path d="M24 3V24" stroke={D} /><rect x="20" y="7" width="8" height="12" rx="2" fill={D} stroke={D} /><path d="M38 8V28" stroke={U} /><rect x="34" y="12" width="8" height="12" rx="2" fill={hollow ? 'none' : U} stroke={U} /></g>);
};
const TYPES: { id: ChartType; label: string }[] = [{ id: 'candles', label: 'Candles' }, { id: 'hollow', label: 'Hollow' }, { id: 'ha', label: 'Heikin Ashi' }, { id: 'bars', label: 'Bars' }, { id: 'line', label: 'Line' }, { id: 'area', label: 'Area' }];

export function ChartSettingsSheet({ params, close }: { params: { sym: string }; close: () => void }) {
  const prefs = useChartPrefs();
  const sym = params.sym;
  const mine = prefs.lines[sym] ?? [];
  const opt = (key: 'grid' | 'lastLine' | 'bidAsk' | 'dayRange' | 'showAlerts' | 'showTrades', label: string, sub: string) => (
    <div className="ind-row plain"><span><b>{label}</b><small>{sub}</small></span><Toggle on={prefs[key]} onChange={v => setChart({ [key]: v } as any)} label={label} /></div>
  );
  return (
    <div className="sheet-body">
      <SheetHead title="Chart settings" sub={sym} onClose={close} />
      <h3 className="group-title">Chart type</h3>
      <div className="type-grid">{TYPES.map(t => <button key={t.id} className={prefs.type === t.id ? 'type-tile on' : 'type-tile'} onClick={() => setChart({ type: t.id })}><Thumb t={t.id} /><small>{t.label}</small></button>)}</div>
      <h3 className="group-title">Display</h3>
      <div className="card ind-list">
        {opt('grid', 'Grid lines', 'Faint price and time guides')}
        {opt('lastLine', 'Last price line', 'Dashed line with a price tag')}
        {opt('bidAsk', 'Bid / ask lines', 'Shows the current spread')}
        {opt('dayRange', 'Day high / low', 'Today’s range on the chart')}
        {opt('showAlerts', 'Price alerts', 'Your active alerts as lines')}
        {opt('showTrades', 'My trades', 'Entry, stop loss and take profit')}
      </div>
      <h3 className="group-title">Your lines · {sym}</h3>
      {mine.length ? (
        <div className="card ind-list">
          {mine.map(p => (
            <div key={p} className="ind-row plain"><span><b>{fmtPrice(sym, p)}</b><small>Horizontal line</small></span>
              <button className="pill-btn" onClick={() => { close(); window.setTimeout(() => nav.sheet('alert', { sym, price: p }), 150); }}>Alert</button>
              <button className="circle-btn sm" onClick={() => removeLine(sym, p)} aria-label="Remove line"><Icon name="trash" size={16} /></button></div>
          ))}
        </div>
      ) : <p className="muted pad">No lines yet. Tap the Line button, then tap the chart.</p>}
      <div className="split-btns">
        {mine.length > 0 && <Button kind="soft" icon="trash" full onClick={() => clearLines(sym)}>Clear lines</Button>}
        <Button kind="ghost" full onClick={() => chartPrefs.set({ type: 'candles', tf: '15m', inds: ['sma20', 'vol'], grid: true, lastLine: true, bidAsk: false, dayRange: false, showAlerts: true, showTrades: true })}>Reset chart</Button>
      </div>
    </div>
  );
}
