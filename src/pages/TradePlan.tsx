import { useEffect, useMemo, useState } from 'react';
import { AssetIcon, Button, Delta, PageHeader, Segmented, Stepper, Toggle } from '../ui/kit';
import { Icon } from '../lib/icons';
import { BY_SYM } from '../engine/instruments';
import { fmtPrice, toUsd, useQuote, notionalUsd, market } from '../engine/market';
import { nav } from '../store/nav';
import { usd } from '../lib/fmt';

type Side = 'buy' | 'sell';
type Type = 'market' | 'limit' | 'stop';

function planMath(sym: string, side: Side, type: Type, size: number, limitPrice: number, slOn: boolean, slPips: number, tpOn: boolean, tpPips: number, lev: number) {
  const i = BY_SYM[sym];
  const q = market.get().quotes[sym];
  const entry = type === 'market' ? (side === 'buy' ? q.ask : q.bid) : limitPrice;
  const units = size * i.lotSize;
  const dir = side === 'buy' ? 1 : -1;
  const sl = slOn ? entry - dir * slPips * i.pip : undefined;
  const tp = tpOn ? entry + dir * tpPips * i.pip : undefined;
  const fx = toUsd(i.quote);
  const risk = slOn ? slPips * i.pip * units * fx : undefined;
  const reward = tpOn ? tpPips * i.pip * units * fx : undefined;
  const spreadCost = (q.ask - q.bid) * units * fx;
  const notional = notionalUsd(sym, units, entry);
  return { entry, units, sl, tp, risk, reward, rr: risk && reward ? reward / risk : undefined, spreadCost, notional, margin: notional / lev, q };
}

export function TradePlan({ params }: { params: { sym: string; side?: Side; slPips?: number; tpPips?: number } }) {
  const sym = params.sym;
  const i = BY_SYM[sym];
  const q = useQuote(sym);
  const [side, setSide] = useState<Side>(params.side ?? 'buy');
  const [type, setType] = useState<Type>('market');
  const [size, setSize] = useState(i.defaultSize);
  const [limitPrice, setLimitPrice] = useState(q.price);
  const [slOn, setSlOn] = useState(!!params.slPips);
  const [tpOn, setTpOn] = useState(!!params.tpPips);
  const stopDefault = i.cat === 'forex' ? 30 : i.cat === 'metals' ? 150 : Math.round((q.price * 0.01) / i.pip);
  const [slPips, setSlPips] = useState<number>(params.slPips ?? stopDefault);
  const [tpPips, setTpPips] = useState<number>(params.tpPips ?? stopDefault * 2);
  const [lev, setLev] = useState(i.cat === 'stocks' ? 5 : 50);
  const [touchedPrice, setTouched] = useState(false);

  useEffect(() => {
    if (type !== 'market' && !touchedPrice) {
      const off = 12 * i.pip * (i.cat === 'forex' ? 1 : 3);
      setLimitPrice(Number((side === 'buy' ? (type === 'limit' ? q.ask - off : q.ask + off) : (type === 'limit' ? q.bid + off : q.bid - off)).toFixed(i.digits)));
    }
  }, [type, side]);

  const m = useMemo(() => planMath(sym, side, type, size, limitPrice, slOn, slPips, tpOn, tpPips, lev), [sym, side, type, size, limitPrice, slOn, slPips, tpOn, tpPips, lev, Math.round(q.price * 1e4)]);

  let warn: string | null = null;
  if (type === 'limit' && (side === 'buy' ? limitPrice >= q.ask : limitPrice <= q.bid)) warn = side === 'buy' ? 'A buy limit must be below the current price.' : 'A sell limit must be above the current price.';
  if (type === 'stop' && (side === 'buy' ? limitPrice <= q.ask : limitPrice >= q.bid)) warn = side === 'buy' ? 'A buy stop must be above the current price.' : 'A sell stop must be below the current price.';
  if (!(size >= i.minSize)) warn = `Minimum size is ${i.minSize} ${i.sizeLabel}.`;

  const review = () => nav.sheet('review', { sym, side, type, size, price: m.entry, sl: m.sl, tp: m.tp, risk: m.risk, reward: m.reward, margin: m.margin, notional: m.notional, lev });
  const fmt = (n: number) => fmtPrice(sym, n);
  return (
    <div className="page-scroll with-bar">
      <PageHeader title={`Trade ${i.name}`} sub="Trade plan · not an order" />
      <section className="card trade-asset">
        <AssetIcon sym={sym} size={46} />
        <div><b>{i.name}</b><small>{new Date().toLocaleDateString('en-GB')}</small></div>
        <div className="ta-right"><b>{fmt(q.price)}</b><Delta v={q.change} plain /></div>
      </section>

      <div className="side-toggle">
        <button className={side === 'buy' ? 'buy on' : 'buy'} onClick={() => setSide('buy')}><Icon name="up" size={18} sw={3} /> Buy</button>
        <button className={side === 'sell' ? 'sell on' : 'sell'} onClick={() => setSide('sell')}><Icon name="down" size={18} sw={3} /> Sell</button>
      </div>

      <Segmented value={type} onChange={t => { setType(t); setTouched(false); }} options={[{ id: 'market', label: 'Market' }, { id: 'limit', label: 'Limit' }, { id: 'stop', label: 'Stop' }]} />

      <div className="two-col">
        <div className="field"><span>Quantity <small>({i.sizeLabel})</small></span><Stepper value={size} onChange={setSize} step={i.step} min={i.minSize} digits={i.step < 1 ? Math.min(4, String(i.step).split('.')[1]?.length ?? 2) : 0} /></div>
        <div className="field"><span>Price</span>
          <div className="price-input"><b>$</b>{type === 'market' ? <input value={fmt(m.entry)} readOnly aria-label="Market price" /> : <input inputMode="decimal" value={limitPrice} onChange={e => { setTouched(true); setLimitPrice(Number(e.target.value) || 0); }} aria-label="Trigger price" />}</div>
        </div>
      </div>
      {warn && <p className="warn"><Icon name="info" size={15} /> {warn}</p>}

      <div className="toggle-row"><b>Set Stop Loss</b><Toggle on={slOn} onChange={setSlOn} label="Stop loss" /></div>
      {slOn && <div className="sub-input"><Stepper value={slPips} onChange={setSlPips} step={i.cat === 'forex' ? 5 : Math.max(1, Math.round(stopDefault / 6))} min={1} digits={0} /><small>{i.cat === 'forex' ? 'pips' : 'points'} · SL at <b>{m.sl !== undefined ? fmt(m.sl) : '—'}</b></small></div>}
      <div className="toggle-row"><b>Set Take Profit</b><Toggle on={tpOn} onChange={setTpOn} label="Take profit" /></div>
      {tpOn && <div className="sub-input"><Stepper value={tpPips} onChange={setTpPips} step={i.cat === 'forex' ? 5 : Math.max(1, Math.round(stopDefault / 6))} min={1} digits={0} /><small>{i.cat === 'forex' ? 'pips' : 'points'} · TP at <b>{m.tp !== undefined ? fmt(m.tp) : '—'}</b></small></div>}

      <div className="lev-row"><small>Leverage</small>{[5, 10, 30, 50, 100].map(l => <button key={l} className={lev === l ? 'chip on' : 'chip'} onClick={() => setLev(l)}>1:{l}</button>)}</div>

      <section className="card summary">
        <div><span>Price</span><b>{fmt(m.entry)}</b></div>
        <div><span>Estimated fees (spread)</span><b>{usd(m.spreadCost)}</b></div>
        <div><span>Margin needed</span><b>{usd(m.margin)}</b></div>
        {m.risk !== undefined && <div><span>Risk at stop</span><b className="down">-{usd(m.risk)}</b></div>}
        {m.reward !== undefined && <div><span>Reward at target</span><b className="up">+{usd(m.reward)}</b></div>}
        {m.rr !== undefined && <div><span>Risk : reward</span><b>1 : {m.rr.toFixed(2)}</b></div>}
        <hr />
        <div className="total"><span>Total amount</span><b>{usd(m.notional)}</b></div>
      </section>

      <div className="action-bar single">
        <Button full size="lg" kind={side === 'buy' ? 'primary' : 'sell'} disabled={!!warn} onClick={review}>Confirm {side === 'buy' ? 'Buy' : 'Sell'}</Button>
      </div>
    </div>
  );
}
