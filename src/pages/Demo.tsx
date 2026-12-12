import { useMemo } from 'react';
import { AiEntry } from './Analyse';
import { TopBar } from '../ui/shared';
import { MarketBrowser } from './Markets';
import { PriceChart } from './Asset';
import { AssetIcon, Button, Delta, Empty, LivePrice, PageHeader, SectionHead, Stat, useCountUp, RoundAction } from '../ui/kit';
import { AreaChart, Bars, Donut } from '../ui/charts';
import { Icon } from '../lib/icons';
import { BY_SYM } from '../engine/instruments';
import { fmtPrice, useQuote } from '../engine/market';
import { badges, level, posPnl, useAccount, useDemo, type Pos } from '../store/demo';
import { nav } from '../store/nav';
import { usd, signedUsd, ago, clock, dayLabel } from '../lib/fmt';

export function PositionRow({ p, quotes }: { p: Pos; quotes: Parameters<typeof posPnl>[1] }) {
  const pnl = posPnl(p, quotes);
  const i = BY_SYM[p.sym];
  return (
    <button className="pos-row" onClick={() => nav.sheet('dmanage', { id: p.id })}>
      <AssetIcon sym={p.sym} size={42} />
      <span className="ar-name"><b>{p.sym} <em className={`side ${p.side}`}>{p.side.toUpperCase()}</em></b><small>{p.size} {i.sizeLabel} @ {fmtPrice(p.sym, p.entry)}</small></span>
      <span className="ar-price"><b className={pnl >= 0 ? 'up' : 'down'}>{signedUsd(pnl)}</b><small>{ago(p.opened)}</small></span>
    </button>
  );
}

export function DemoHome() {
  const { d, acct, quotes } = useAccount();
  const eq = useCountUp(acct.equity);
  const lv = level(d.xp);
  const curve = d.curve.length > 1 ? d.curve : [...d.curve, { t: Date.now() + 1, v: d.curve[0].v }];
  const done = badges(d).filter(b => b.done).length;
  const up = acct.returnPct >= 0;
  return (
    <div className="page-scroll demo-page">
      <TopBar demo />
      <section className="demo-hero">
        <div className="dh-top"><span className="promo-badge dark"><i className="live-dot" /> DEMO ACCOUNT</span><button className="pill-btn dark" onClick={() => nav.sheet('daccount')}>Details <Icon name="chevR" size={14} sw={2.6} /></button></div>
        <small>Equity</small>
        <b className="dh-amount">{usd(eq)}</b>
        <div className="dh-meta"><span className={`pill-outline on-y ${up ? 'up' : 'down'}`}>{signedUsd(acct.equity - d.start - d.deposits)} ({acct.returnPct >= 0 ? '+' : ''}{acct.returnPct.toFixed(2)}%)</span><small>since start</small></div>
        <div className="dh-grid">
          <div><small>Balance</small><b>{usd(d.balance)}</b></div>
          <div><small>Floating P/L</small><b>{signedUsd(acct.floating)}</b></div>
          <div><small>Free margin</small><b>{usd(Math.max(0, acct.free), 0)}</b></div>
        </div>
        <i className="shine" />
      </section>

      <div className="actions-row">
        <RoundAction dark icon="plus" label="New trade" onClick={() => nav.sheet('dpicker')} />
        <RoundAction dark icon="wallet" label="Top up" onClick={() => nav.sheet('dtopup')} />
        <RoundAction dark icon="sliders" label={`1:${d.lev}`} onClick={() => nav.sheet('dleverage')} />
        <RoundAction dark icon="trophy" label="Badges" onClick={() => nav.push('badges')} />
      </div>

      <section className="card equity-card">
        <div className="eq-head"><b>Equity curve</b><small>{d.curve.length} snapshots</small></div>
        <AreaChart series={curve} up={up} height={170} tone="gold" fmt={n => usd(n)} />
      </section>

      <SectionHead title="Open positions" sub={`${d.positions.length} open · ${d.pending.length} pending`} action="All" onAction={() => nav.tab('dpositions')} />
      {d.positions.length ? (
        <div className="list card-list">{d.positions.slice(0, 3).map(p => <PositionRow key={p.id} p={p} quotes={quotes} />)}</div>
      ) : (
        <Empty icon="rocket" title="No open trades" text="Pick a market and place your first paper trade. No risk, all learning." action="New trade" onAction={() => nav.sheet('dpicker')} />
      )}

      <SectionHead title="Performance" />
      <div className="stat-grid">
        <Stat label="Win rate" value={d.history.length ? `${acct.winRate.toFixed(0)}%` : '—'} />
        <Stat label="Trades" value={String(d.history.length)} />
        <Stat label="Realised P/L" value={signedUsd(acct.realized)} tone={acct.realized >= 0 ? 'up' : 'down'} />
        <Stat label="Profit factor" value={d.history.length ? (acct.profitFactor === Infinity ? '∞' : acct.profitFactor.toFixed(2)) : '—'} />
      </div>

      <button className="card demo-card" onClick={() => nav.push('badges')}>
        <span className="dc-ico"><Icon name="trophy" size={24} /></span>
        <span><b>Level {lv.lv} · {done}/8 badges</b><small>{lv.next} XP to level {lv.lv + 1}</small><i className="xp"><em style={{ width: `${lv.pct}%` }} /></i></span>
        <Icon name="chevR" size={20} sw={2.6} />
      </button>
      <p className="fine">Demo trading uses simulated prices and virtual funds. Results are not indicative of real trading.</p>
    </div>
  );
}

export function DemoMarkets() { return <MarketBrowser demo />; }

export function DemoPositions() {
  const { d, acct, quotes } = useAccount();
  return (
    <div className="page-scroll demo-page">
      <TopBar demo />
      <div className="page-title"><h1>Positions</h1><small>Manage open trades and pending orders</small></div>
      <section className="card pos-summary">
        <Stat label="Floating P/L" value={signedUsd(acct.floating)} tone={acct.floating >= 0 ? 'up' : 'down'} />
        <Stat label="Margin used" value={usd(acct.used, 0)} />
        <Stat label="Margin level" value={acct.level === null ? '—' : `${acct.level.toFixed(0)}%`} tone={acct.level !== null && acct.level < 120 ? 'down' : undefined} />
      </section>
      <SectionHead title="Open" sub={`${d.positions.length} trade${d.positions.length === 1 ? '' : 's'}`} action={d.positions.length > 1 ? 'Close all' : undefined} onAction={() => nav.sheet('confirm', { title: 'Close all positions?', text: `This closes ${d.positions.length} trades at the current market price.`, ok: 'Close all', danger: true, action: 'closeAll' })} />
      {d.positions.length ? <div className="list card-list">{d.positions.map(p => <PositionRow key={p.id} p={p} quotes={quotes} />)}</div> : <Empty icon="layers" title="Nothing open" text="Open trades will appear here with live profit and loss." action="New trade" onAction={() => nav.sheet('dpicker')} />}
      <SectionHead title="Pending orders" sub={`${d.pending.length} waiting`} />
      {d.pending.length ? (
        <div className="list card-list">
          {d.pending.map(o => (
            <div key={o.id} className="plan-row">
              <AssetIcon sym={o.sym} size={42} />
              <button onClick={() => nav.push('dasset', { sym: o.sym })}><b>{o.side.toUpperCase()} {o.type} {o.sym}</b><small>{o.size} @ {fmtPrice(o.sym, o.price)} · {ago(o.created)}</small></button>
              <button className="icon-btn" aria-label="Cancel order" onClick={() => nav.sheet('confirm', { title: 'Cancel this order?', text: `${o.side} ${o.type} ${o.sym} at ${fmtPrice(o.sym, o.price)}`, ok: 'Cancel order', danger: true, action: 'cancelPending', arg: o.id })}><Icon name="x" size={18} sw={2.4} /></button>
            </div>
          ))}
        </div>
      ) : <p className="muted pad">Limit and stop orders you place will wait here until price reaches them.</p>}
    </div>
  );
}

export function DemoHistory() {
  const { d, acct } = useAccount();
  const rows = [...d.history].reverse();
  const groups = rows.reduce<Record<string, typeof rows>>((a, t) => { (a[dayLabel(t.closed)] ??= []).push(t); return a; }, {});
  const bars = d.history.slice(-24).map(t => ({ v: t.pnl, label: t.sym }));
  const bySide = [{ v: d.history.filter(t => t.side === 'buy').length, color: '#22B04B' }, { v: d.history.filter(t => t.side === 'sell').length, color: '#E52020' }];
  return (
    <div className="page-scroll demo-page">
      <TopBar demo />
      <div className="page-title"><h1>History</h1><small>Review what worked and what did not</small></div>
      {rows.length ? (
        <>
          <section className="card hist-hero">
            <Donut parts={acct.wins + acct.losses ? [{ v: acct.wins, color: '#22B04B' }, { v: acct.losses, color: '#E52020' }] : [{ v: 1, color: 'var(--line)' }]} size={112} thickness={14}><b>{acct.winRate.toFixed(0)}%</b><small>win</small></Donut>
            <div className="hh-stats"><Stat label="Realised" value={signedUsd(acct.realized)} tone={acct.realized >= 0 ? 'up' : 'down'} /><Stat label="Avg win" value={signedUsd(acct.avgWin)} tone="up" /><Stat label="Avg loss" value={signedUsd(acct.avgLoss)} tone="down" /><Stat label="Best / worst" value={`${signedUsd(acct.best, 0)} / ${signedUsd(acct.worst, 0)}`} /></div>
          </section>
          <section className="card"><div className="eq-head"><b>Last {bars.length} trades</b><small>{bySide[0].v} buys · {bySide[1].v} sells</small></div><Bars data={bars} height={78} /></section>
          {Object.entries(groups).map(([day, ts]) => (
            <div key={day}>
              <h3 className="group-title">{day}</h3>
              <div className="list card-list">
                {ts.map(t => (
                  <button key={t.id} className="pos-row" onClick={() => nav.sheet('dtrade', { id: t.id })}>
                    <AssetIcon sym={t.sym} size={42} />
                    <span className="ar-name"><b>{t.sym} <em className={`side ${t.side}`}>{t.side.toUpperCase()}</em></b><small>{t.size} · {fmtPrice(t.sym, t.entry)} → {fmtPrice(t.sym, t.exit)}</small></span>
                    <span className="ar-price"><b className={t.pnl >= 0 ? 'up' : 'down'}>{signedUsd(t.pnl)}</b><small>{clock(t.closed)} · {t.reason === 'manual' ? 'closed' : t.reason.toUpperCase()}</small></span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </>
      ) : <Empty icon="history" title="No closed trades yet" text="Close a position and it lands here with a full breakdown." action="New trade" onAction={() => nav.sheet('dpicker')} />}
    </div>
  );
}

export function DemoAsset({ params }: { params: { sym: string } }) {
  const sym = params.sym, i = BY_SYM[sym];
  const q = useQuote(sym);
  const { d, quotes } = useAccount();
  const mine = d.positions.filter(p => p.sym === sym);
  const pend = d.pending.filter(p => p.sym === sym);
  return (
    <div className="page-scroll with-bar demo-page">
      <PageHeader title={i.name} sub={i.simulated ? `${sym} · simulated demo market` : `${sym} · demo`} />
      <section className="asset-hero"><AssetIcon sym={sym} size={52} /><div className="ah-price"><small>Live price</small><b><LivePrice sym={sym} size={34} /></b></div><Delta v={q.change} big /></section>
      <PriceChart sym={sym} demo />
      <div className="stat-grid">
        <Stat label="Bid" value={fmtPrice(sym, q.bid)} /><Stat label="Ask" value={fmtPrice(sym, q.ask)} />
        <Stat label="Day high" value={fmtPrice(sym, q.high24)} tone="up" /><Stat label="Day low" value={fmtPrice(sym, q.low24)} tone="down" />
      </div>
      {!i.simulated && <AiEntry sym={sym} />}
      {mine.length > 0 && <><SectionHead title="Your trades" /><div className="list card-list">{mine.map(p => <PositionRow key={p.id} p={p} quotes={quotes} />)}</div></>}
      {pend.length > 0 && <p className="muted pad">{pend.length} pending order{pend.length > 1 ? 's' : ''} on this market.</p>}
      <div className="action-bar">
        <button className="act sell" onClick={() => nav.sheet('dorder', { sym, side: 'sell' })}><Icon name="down" size={20} sw={3} /><span>Sell<small>{fmtPrice(sym, q.bid)}</small></span></button>
        <button className="act buy" onClick={() => nav.sheet('dorder', { sym, side: 'buy' })}><Icon name="up" size={20} sw={3} /><span>Buy<small>{fmtPrice(sym, q.ask)}</small></span></button>
      </div>
    </div>
  );
}

export function Achievements() {
  const d = useDemo();
  const list = badges(d);
  const lv = level(d.xp);
  const done = list.filter(b => b.done).length;
  const shown = useCountUp(d.xp, 600);
  return useMemo(() => (
    <div className="page-scroll demo-page">
      <PageHeader title="Achievements" sub={`${done} of ${list.length} unlocked`} />
      <section className="card level-card"><div className="lv-ring" style={{ ['--p' as any]: `${lv.pct}%` }}><b>{lv.lv}</b><small>LEVEL</small></div><div><b>{Math.round(shown)} XP</b><small>{lv.next} XP to level {lv.lv + 1}</small></div></section>
      <div className="badge-grid">
        {list.map((b, k) => (
          <button key={b.id} className={b.done ? 'badge-card done' : 'badge-card'} onClick={() => nav.sheet('dbadge', { id: b.id })} style={{ animationDelay: `${k * 45}ms` }}>
            <span className="badge-ico"><Icon name={b.icon} size={26} sw={1.9} /></span>
            <b>{b.title}</b><small>{b.desc}</small>
            <i className="xp"><em style={{ width: `${(b.progress / b.goal) * 100}%` }} /></i>
          </button>
        ))}
      </div>
      <Button full kind="dark" icon="plus" onClick={() => { nav.pop(); window.setTimeout(() => nav.sheet('dpicker'), 320); }}>Place a trade</Button>
    </div>
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [d, shown]);
}
