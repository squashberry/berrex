import { TopBar } from '../ui/shared';
import { AssetIcon, Button, Delta, Empty, SectionHead, Stat, useCountUp } from '../ui/kit';
import { Donut } from '../ui/charts';
import { Icon } from '../lib/icons';
import { usePortfolio, CAT_COLOR } from '../store/portfolio';
import { useSettings, settings, removePlan } from '../store/settings';
import { nav } from '../store/nav';
import { BY_SYM } from '../engine/instruments';
import { fmtPrice } from '../engine/market';
import { usd, signedUsd, ago } from '../lib/fmt';

export function Wallet() {
  const p = usePortfolio();
  const s = useSettings();
  const total = useCountUp(p.value);
  const hide = s.hideBalance;
  const mask = (t: string) => (hide ? '••••' : t);
  const parts = Object.entries(p.byCat).map(([k, v]) => ({ k, v, color: CAT_COLOR[k as keyof typeof CAT_COLOR] }));
  return (
    <div className="page-scroll">
      <TopBar />
      <div className="page-title"><h1>Wallet</h1><small>Track what you own, plan what you want</small></div>

      <section className="card wallet-hero">
        <div className="wh-top"><small>Total value</small><button className="icon-btn" onClick={() => settings.set({ hideBalance: !hide })} aria-label="Toggle balance visibility"><Icon name={hide ? 'eyeOff' : 'eye'} size={18} /></button></div>
        <b className="wh-amount">{hide ? '$ ••••••' : usd(total)}</b>
        <div className="wh-stats">
          <Stat label="Invested" value={mask(usd(p.cost, 0))} />
          <Stat label="Total P/L" value={mask(signedUsd(p.pnl, 0))} tone={p.pnl >= 0 ? 'up' : 'down'} />
          <Stat label="Return" value={`${p.pnlPct >= 0 ? '+' : ''}${p.pnlPct.toFixed(1)}%`} tone={p.pnl >= 0 ? 'up' : 'down'} />
        </div>
      </section>

      {s.sample && !p.empty && (
        <div className="banner"><Icon name="info" size={18} /><span><b>Sample portfolio.</b> These holdings are examples.</span><button className="pill-btn" onClick={() => nav.sheet('confirm', { title: 'Clear sample holdings?', text: 'This removes every holding from your wallet. You can add your own afterwards.', ok: 'Clear holdings', danger: true, action: 'clearHoldings' })}>Clear</button></div>
      )}

      {p.empty ? (
        <Empty icon="wallet" title="Your wallet is empty" text="Add the assets you hold to see live value, P/L and allocation." action="Add holding" onAction={() => nav.sheet('holding', {})} />
      ) : (
        <>
          <section className="card alloc">
            <Donut parts={parts.map(x => ({ v: x.v, color: x.color }))} size={128}><small>Assets</small><b>{p.rows.length}</b></Donut>
            <ul>{parts.sort((a, b) => b.v - a.v).map(x => <li key={x.k}><i style={{ background: x.color }} /><span>{x.k[0].toUpperCase() + x.k.slice(1)}</span><b>{((x.v / p.value) * 100).toFixed(0)}%</b></li>)}</ul>
          </section>
          <SectionHead title="Holdings" action="Add" onAction={() => nav.sheet('holding', {})} />
          <div className="list card-list">
            {p.rows.map(r => (
              <button key={r.id} className="asset-row hold" onClick={() => nav.sheet('holding', { id: r.id })}>
                <AssetIcon sym={r.sym} />
                <span className="ar-name"><b>{BY_SYM[r.sym].name}</b><small>{r.qty} {BY_SYM[r.sym].base} · avg {fmtPrice(r.sym, r.avg)}</small></span>
                <span className="ar-price"><b>{mask(usd(r.value))}</b><Delta v={r.pnlPct} plain /></span>
              </button>
            ))}
          </div>
        </>
      )}

      <SectionHead title="Saved trade plans" sub={`${s.plans.length} saved`} />
      {s.plans.length ? (
        <div className="list card-list">
          {s.plans.slice(0, 6).map(pl => (
            <div key={pl.id} className="plan-row">
              <AssetIcon sym={pl.sym} size={40} />
              <button onClick={() => nav.push('asset', { sym: pl.sym })}><b>{pl.side === 'buy' ? 'Buy' : 'Sell'} {pl.sym}</b><small>{pl.size} {BY_SYM[pl.sym].sizeLabel} @ {fmtPrice(pl.sym, pl.price)} · {ago(pl.created)}</small></button>
              <button className="icon-btn" aria-label="Delete plan" onClick={() => removePlan(pl.id)}><Icon name="trash" size={18} /></button>
            </div>
          ))}
        </div>
      ) : <p className="muted pad">Plans you save from the trade screen show up here.</p>}

      <SectionHead title="Price alerts" action="Manage" onAction={() => nav.push('alerts')} />
      <button className="card link-card" onClick={() => nav.push('alerts')}>
        <span className="lc-ico"><Icon name="bell" size={22} /></span>
        <span><b>{s.alerts.filter(a => !a.firedAt).length} active</b><small>{s.alerts.filter(a => a.firedAt).length} triggered</small></span><Icon name="chevR" size={18} />
      </button>
      <div style={{ height: 8 }} />
      <Button full kind="dark" icon="plus" onClick={() => nav.sheet('holding', {})}>Add holding</Button>
    </div>
  );
}
