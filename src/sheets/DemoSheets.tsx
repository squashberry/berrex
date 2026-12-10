import { useEffect, useMemo, useState } from 'react';
import { AssetIcon, Button, Chips, Delta, Empty, Field, LivePrice, Segmented, Stat, Stepper, Toggle } from '../ui/kit';
import { Icon } from '../lib/icons';
import { SheetHead } from './Sheets';
import { BY_SYM, INSTRUMENTS } from '../engine/instruments';
import { fmtPrice, market, pnlUsd, useMarket, useQuote } from '../engine/market';
import { badges, closePosition, demo, LEVERAGE, markFor, modifyPosition, placeOrder, posPnl, requiredMargin, setLeverage, topUp, useAccount, useDemo, validate, type OrderType, type Side } from '../store/demo';
import { nav } from '../store/nav';
import { toast } from '../store/toast';
import { clock, ago, signedUsd, usd } from '../lib/fmt';

type P = { params: any; close: () => void };

/* ───────── Market picker ───────── */
export function DPicker({ params, close }: P) {
  const { quotes } = useMarket();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const term = q.trim().toLowerCase();
  const list = INSTRUMENTS.filter(i => (cat === 'all' || i.cat === cat) && (!term || i.sym.toLowerCase().includes(term) || i.name.toLowerCase().includes(term)));
  const pick = (sym: string) => { if (params.plan) { close(); window.setTimeout(() => nav.push('trade', { sym }), 150); } else nav.sheet('dorder', { sym, side: 'buy' }); };
  return (
    <div className="sheet-body full">
      <SheetHead title={params.plan ? 'Plan a trade' : 'New demo trade'} sub="Choose a market" onClose={close} />
      <div className="search-box"><Icon name="search" size={19} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search markets" aria-label="Search markets" /></div>
      <Chips value={cat} onChange={setCat} options={['all', 'forex', 'crypto', 'metals', 'stocks'].map(x => ({ id: x, label: x === 'all' ? 'All' : x[0].toUpperCase() + x.slice(1) }))} />
      <div className="list card-list">
        {list.map(i => (
          <button key={i.sym} className="asset-row simple" onClick={() => pick(i.sym)}>
            <AssetIcon sym={i.sym} size={40} />
            <span className="ar-name"><b>{i.name}</b><small>{i.sym}</small></span>
            <span className="ar-price"><b><LivePrice sym={i.sym} /></b><Delta v={quotes[i.sym].change} plain /></span>
          </button>
        ))}
      </div>
      {!list.length && <Empty icon="search" title="No match" text="Try another search." />}
    </div>
  );
}

/* ───────── Order ticket ───────── */
export function DOrder({ params, close }: P) {
  const sym: string = params.sym;
  const i = BY_SYM[sym];
  const q = useQuote(sym);
  const { d, acct } = useAccount();
  const [side, setSide] = useState<Side>(params.side ?? 'buy');
  const [type, setType] = useState<OrderType>('market');
  const [size, setSize] = useState(i.defaultSize);
  const [price, setPrice] = useState(0);
  const [touched, setTouched] = useState(false);
  const base = i.cat === 'forex' ? 30 : i.cat === 'metals' ? 150 : Math.max(1, Math.round((q.price * 0.008) / i.pip));
  const [slOn, setSlOn] = useState(!!params.slPips);
  const [tpOn, setTpOn] = useState(!!params.tpPips);
  const [slD, setSlD] = useState<number>(params.slPips ?? base);
  const [tpD, setTpD] = useState<number>(params.tpPips ?? base * 2);
  const unit = i.cat === 'forex' ? 'pips' : 'pts';

  useEffect(() => {
    if (type === 'market' || touched) return;
    const off = i.pip * (i.cat === 'forex' ? 15 : 40);
    const v = type === 'limit' ? (side === 'buy' ? q.ask - off : q.bid + off) : (side === 'buy' ? q.ask + off : q.bid - off);
    setPrice(Number(v.toFixed(i.digits)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, side]);

  const entry = type === 'market' ? (side === 'buy' ? q.ask : q.bid) : price;
  const dir = side === 'buy' ? 1 : -1;
  const sl = slOn ? Number((entry - dir * slD * i.pip).toFixed(i.digits)) : undefined;
  const tp = tpOn ? Number((entry + dir * tpD * i.pip).toFixed(i.digits)) : undefined;
  const margin = requiredMargin(sym, size, entry || q.price, d.lev);
  const units = size * i.lotSize;
  const risk = sl !== undefined ? -pnlUsd(sym, side, units, entry, sl) : undefined;
  const reward = tp !== undefined ? pnlUsd(sym, side, units, entry, tp) : undefined;
  const err = useMemo(() => validate({ sym, side, type, size, price: type === 'market' ? undefined : price, sl, tp }), [sym, side, type, size, price, sl, tp, Math.round(q.price * 1e3), d.positions.length]);
  const presets = [0.5, 1, 2, 5].map(m => Number((i.defaultSize * m).toFixed(4)));
  const digits = i.step < 1 ? Math.min(4, String(i.step).split('.')[1]?.length ?? 2) : 0;

  const submit = () => {
    const r = placeOrder({ sym, side, type, size, price: type === 'market' ? undefined : price, sl, tp });
    if (!r.ok) { toast.push({ title: 'Order rejected', body: r.error, tone: 'bad', icon: 'x' }); return; }
    nav.closeAllSheets();
    window.setTimeout(() => nav.sheet('success', { title: type === 'market' ? 'Order filled' : 'Order placed', text: r.msg, cta: 'View positions', tab: 'dpositions', secondary: { label: 'Keep trading' } }), 340);
  };

  return (
    <div className="sheet-body full ticket">
      <SheetHead title={<span className="tk-title"><AssetIcon sym={sym} size={30} /> {sym}</span>} sub={`Demo · 1:${d.lev} leverage`} onClose={close} right={<button className="pill-btn" onClick={() => nav.sheet('dleverage')}>1:{d.lev}</button>} />
      <div className="tk-quote"><div><small>Bid</small><b className="down">{fmtPrice(sym, q.bid)}</b></div><div className="tk-spread">{((q.ask - q.bid) / i.pip).toFixed(1)}</div><div><small>Ask</small><b className="up">{fmtPrice(sym, q.ask)}</b></div></div>
      <div className="side-toggle">
        <button className={side === 'buy' ? 'buy on' : 'buy'} onClick={() => setSide('buy')}><Icon name="up" size={18} sw={3} /> Buy</button>
        <button className={side === 'sell' ? 'sell on' : 'sell'} onClick={() => setSide('sell')}><Icon name="down" size={18} sw={3} /> Sell</button>
      </div>
      <Segmented value={type} onChange={t => { setType(t); setTouched(false); }} options={[{ id: 'market', label: 'Market' }, { id: 'limit', label: 'Limit' }, { id: 'stop', label: 'Stop' }]} />
      <Field label={`Size (${i.sizeLabel})`}><Stepper value={size} onChange={setSize} step={i.step} min={i.minSize} digits={digits} /></Field>
      <div className="chip-wrap">{presets.map(p => <button key={p} className={size === p ? 'chip on' : 'chip'} onClick={() => setSize(p)}>{p}</button>)}</div>
      {type !== 'market' && <Field label={type === 'limit' ? 'Limit price' : 'Stop price'}><Stepper value={price} onChange={v => { setTouched(true); setPrice(v); }} step={i.pip * 5} min={0} digits={i.digits} /></Field>}
      <div className="toggle-row"><b>Stop loss</b><Toggle on={slOn} onChange={setSlOn} label="Stop loss" /></div>
      {slOn && <div className="sub-input"><Stepper value={slD} onChange={setSlD} step={Math.max(1, Math.round(base / 6))} min={1} digits={0} /><small>{unit} · at <b>{sl !== undefined ? fmtPrice(sym, sl) : '—'}</b></small></div>}
      <div className="toggle-row"><b>Take profit</b><Toggle on={tpOn} onChange={setTpOn} label="Take profit" /></div>
      {tpOn && <div className="sub-input"><Stepper value={tpD} onChange={setTpD} step={Math.max(1, Math.round(base / 6))} min={1} digits={0} /><small>{unit} · at <b>{tp !== undefined ? fmtPrice(sym, tp) : '—'}</b></small></div>}
      <section className="card summary">
        <div><span>Entry</span><b>{fmtPrice(sym, entry)}{type === 'market' && <em className="live-tag">live</em>}</b></div>
        <div><span>Margin required</span><b>{usd(margin)}</b></div>
        <div><span>Free margin</span><b className={acct.free - margin < 0 ? 'down' : ''}>{usd(acct.free)}</b></div>
        {risk !== undefined && <div><span>Risk at stop</span><b className="down">-{usd(risk)}</b></div>}
        {reward !== undefined && <div><span>Reward at target</span><b className="up">+{usd(reward)}</b></div>}
        {risk && reward ? <div><span>Risk : reward</span><b>1 : {(reward / risk).toFixed(2)}</b></div> : null}
      </section>
      {err && <p className="warn"><Icon name="info" size={15} /> {err}</p>}
      <div className="sticky-cta"><Button full size="lg" kind={side === 'buy' ? 'buy' : 'sell'} disabled={!!err} onClick={submit}>{type === 'market' ? (side === 'buy' ? 'Buy' : 'Sell') : `Place ${side} ${type}`} {size} {i.sizeLabel}</Button></div>
    </div>
  );
}

/* ───────── Manage position ───────── */
export function DManage({ params, close }: P) {
  const { d, quotes } = useAccount();
  const p = d.positions.find(x => x.id === params.id);
  const i = p ? BY_SYM[p.sym] : null;
  const [slOn, setSlOn] = useState(!!p?.sl);
  const [tpOn, setTpOn] = useState(!!p?.tp);
  const [sl, setSl] = useState(p?.sl ?? 0);
  const [tp, setTp] = useState(p?.tp ?? 0);
  useEffect(() => {
    if (!p) return;
    const mk = markFor(p, market.get().quotes);
    const off = (i!.cat === 'forex' ? 30 : 100) * i!.pip;
    if (!p.sl) setSl(Number((p.side === 'buy' ? mk - off : mk + off).toFixed(i!.digits)));
    if (!p.tp) setTp(Number((p.side === 'buy' ? mk + off * 2 : mk - off * 2).toFixed(i!.digits)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.id]);
  if (!p || !i) return <div className="sheet-body"><SheetHead title="Position" onClose={close} /><Empty icon="check" title="Position closed" text="This trade is no longer open." action="Done" onAction={close} /></div>;
  const pnl = posPnl(p, quotes);
  const mark = markFor(p, quotes);
  const save = () => {
    const e = modifyPosition(p.id, slOn ? sl : undefined, tpOn ? tp : undefined);
    if (e) { toast.push({ title: 'Cannot update', body: e, tone: 'bad', icon: 'x' }); return; }
    toast.push({ title: 'Levels updated', tone: 'ok', icon: 'shield' });
  };
  const closeIt = (size?: number) => {
    const r = closePosition(p.id, 'manual', size);
    if (r === null) return;
    toast.push({ title: size ? 'Partially closed' : 'Position closed', body: `${r >= 0 ? '+' : '-'}${usd(Math.abs(r))}`, tone: r >= 0 ? 'ok' : 'bad', icon: r >= 0 ? 'check' : 'down' });
    if (!size) close();
  };
  return (
    <div className="sheet-body">
      <SheetHead title={<span className="tk-title"><AssetIcon sym={p.sym} size={30} /> {p.sym} <em className={`side ${p.side}`}>{p.side.toUpperCase()}</em></span>} sub={`Opened ${ago(p.opened)} · ${clock(p.opened)}`} onClose={close} />
      <div className={`pnl-hero ${pnl >= 0 ? 'up' : 'down'}`}><small>Floating P/L</small><b>{signedUsd(pnl)}</b></div>
      <div className="stat-grid">
        <Stat label="Entry" value={fmtPrice(p.sym, p.entry)} /><Stat label="Current" value={fmtPrice(p.sym, mark)} />
        <Stat label="Size" value={`${p.size} ${i.sizeLabel}`} /><Stat label="Margin" value={usd(p.margin)} />
      </div>
      <div className="toggle-row"><b>Stop loss</b><Toggle on={slOn} onChange={setSlOn} label="Stop loss" /></div>
      {slOn && <div className="sub-input"><Stepper value={sl} onChange={setSl} step={i.pip * 5} min={0} digits={i.digits} /></div>}
      <div className="toggle-row"><b>Take profit</b><Toggle on={tpOn} onChange={setTpOn} label="Take profit" /></div>
      {tpOn && <div className="sub-input"><Stepper value={tp} onChange={setTp} step={i.pip * 5} min={0} digits={i.digits} /></div>}
      <Button full kind="soft" icon="shield" onClick={save}>Update levels</Button>
      {p.size >= i.minSize * 2 && (
        <><h3 className="group-title">Partial close</h3>
        <div className="chip-wrap">{[0.25, 0.5, 0.75].map(f => { const s = Number((p.size * f).toFixed(4)); return <button key={f} className="chip" disabled={s < i.minSize} onClick={() => closeIt(s)}>{f * 100}%</button>; })}</div></>
      )}
      <Button full size="lg" kind="dark" onClick={() => closeIt()}>Close position</Button>
    </div>
  );
}

/* ───────── Top up ───────── */
export function DTopUp({ close }: P) {
  const [amt, setAmt] = useState(5000);
  return (
    <div className="sheet-body">
      <SheetHead title="Top up demo funds" sub="Virtual money only" onClose={close} />
      <div className="chip-wrap">{[1000, 5000, 10000, 50000].map(a => <button key={a} className={amt === a ? 'chip on' : 'chip'} onClick={() => setAmt(a)}>{usd(a, 0)}</button>)}</div>
      <Field label="Amount (USD)"><Stepper value={amt} onChange={setAmt} step={500} min={100} max={1000000} digits={0} /></Field>
      <Button full size="lg" icon="plus" onClick={() => { topUp(amt); toast.push({ title: 'Funds added', body: `+${usd(amt, 0)} virtual`, tone: 'ok', icon: 'wallet' }); close(); }}>Add {usd(amt, 0)}</Button>
    </div>
  );
}

/* ───────── Leverage ───────── */
export function DLeverage({ close }: P) {
  const d = useDemo();
  return (
    <div className="sheet-body">
      <SheetHead title="Leverage" sub="Applies to new trades" onClose={close} />
      <div className="list card-list">
        {LEVERAGE.map(l => (
          <button key={l} className={d.lev === l ? 'set-row on' : 'set-row'} onClick={() => { setLeverage(l); toast.push({ title: `Leverage set to 1:${l}`, tone: 'info', icon: 'sliders' }); close(); }}>
            <span className="set-ico"><b>{l}×</b></span><span className="set-text"><b>1:{l}</b><small>{l <= 20 ? 'Conservative' : l <= 50 ? 'Balanced' : 'Aggressive'}</small></span>{d.lev === l && <Icon name="check" size={20} sw={3} />}
          </button>
        ))}
      </div>
      <p className="fine">Higher leverage needs less margin but amplifies losses just as much as gains.</p>
    </div>
  );
}

/* ───────── Closed trade detail ───────── */
export function DTrade({ params, close }: P) {
  const t = demo.get().history.find(x => x.id === params.id);
  if (!t) return <div className="sheet-body"><SheetHead title="Trade" onClose={close} /><Empty icon="history" title="Not found" text="This trade is no longer in history." /></div>;
  const i = BY_SYM[t.sym];
  const mins = Math.max(1, Math.round((t.closed - t.opened) / 60000));
  return (
    <div className="sheet-body">
      <SheetHead title={<span className="tk-title"><AssetIcon sym={t.sym} size={30} /> {t.sym} <em className={`side ${t.side}`}>{t.side.toUpperCase()}</em></span>} sub={new Date(t.closed).toLocaleString()} onClose={close} />
      <div className={`pnl-hero ${t.pnl >= 0 ? 'up' : 'down'}`}><small>Result</small><b>{signedUsd(t.pnl)}</b></div>
      <div className="stat-grid">
        <Stat label="Entry" value={fmtPrice(t.sym, t.entry)} /><Stat label="Exit" value={fmtPrice(t.sym, t.exit)} />
        <Stat label="Size" value={`${t.size} ${i.sizeLabel}`} /><Stat label="Held" value={mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`} />
        <Stat label="Closed by" value={{ manual: 'You', sl: 'Stop loss', tp: 'Take profit', partial: 'Partial close', margin: 'Margin call' }[t.reason]} />
        <Stat label="Move" value={`${(((t.exit / t.entry) - 1) * 100 * (t.side === 'buy' ? 1 : -1)).toFixed(2)}%`} tone={t.pnl >= 0 ? 'up' : 'down'} />
      </div>
      <Button full kind="soft" icon="refresh" onClick={() => { close(); window.setTimeout(() => nav.sheet('dorder', { sym: t.sym, side: t.side }), 330); }}>Trade {t.sym} again</Button>
    </div>
  );
}

/* ───────── Badge ───────── */
export function DBadge({ params, close }: P) {
  const d = useDemo();
  const b = badges(d).find(x => x.id === params.id);
  if (!b) return null;
  return (
    <div className="dialog-body center">
      <span className={b.done ? 'badge-ico big done' : 'badge-ico big'}><Icon name={b.icon} size={40} sw={1.8} /></span>
      <small className="eyebrow">{b.done ? 'UNLOCKED' : 'LOCKED'}</small>
      <h2>{b.title}</h2><p>{b.desc}</p>
      <i className="xp wide"><em style={{ width: `${(b.progress / b.goal) * 100}%` }} /></i>
      <small className="muted">{b.id === 'profit' ? `${usd(b.progress, 0)} / ${usd(b.goal, 0)}` : `${b.progress} / ${b.goal}`}</small>
      <Button full onClick={close}>{b.done ? 'Nice!' : 'Got it'}</Button>
    </div>
  );
}

/* ───────── Account ───────── */
export function DAccount({ close }: P) {
  const { d, acct } = useAccount();
  const row = (k: string, v: string, tone?: string) => <div key={k}><span>{k}</span><b className={tone}>{v}</b></div>;
  return (
    <div className="sheet-body">
      <SheetHead title="Demo account" sub="Virtual funds · simulated prices" onClose={close} />
      <section className="card summary">
        {row('Balance', usd(d.balance))}{row('Equity', usd(acct.equity))}{row('Floating P/L', signedUsd(acct.floating), acct.floating >= 0 ? 'up' : 'down')}
        {row('Margin used', usd(acct.used))}{row('Free margin', usd(Math.max(0, acct.free)))}{row('Margin level', acct.level === null ? '—' : `${acct.level.toFixed(0)}%`)}
        {row('Starting balance', usd(d.start, 0))}{row('Top-ups', usd(d.deposits, 0))}{row('Leverage', `1:${d.lev}`)}
      </section>
      <div className="split-btns"><Button kind="soft" full icon="plus" onClick={() => nav.sheet('dtopup')}>Top up</Button><Button kind="ghost" full icon="refresh" onClick={() => nav.sheet('confirm', { title: 'Reset the demo account?', text: 'Positions, orders and history are cleared and your balance returns to $10,000.', ok: 'Reset', danger: true, action: 'resetDemo' })}>Reset</Button></div>
    </div>
  );
}

