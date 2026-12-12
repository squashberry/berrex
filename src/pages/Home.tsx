import { useEffect, useMemo } from 'react';
import { TopBar } from '../ui/shared';
import { AdSlot, Adsterra300x250 } from '../ui/AdSlot';
import { AssetRow, Button, Delta, RoundAction, SectionHead, Empty, useCountUp, AssetIcon, Stat } from '../ui/kit';
import { Sparkline, Gauge } from '../ui/charts';
import { Icon, type IconName } from '../lib/icons';
import { nav } from '../store/nav';
import { useSettings, settings } from '../store/settings';
import { usePortfolio } from '../store/portfolio';
import { useMarket, prefetchCandles } from '../engine/market';
import { useIsGuest } from '../store/auth';
import { calendar, stories } from '../engine/content';
import { useLiveData } from '../engine/live';
import { useAccount } from '../store/demo';
import { greeting, usd, dayLabel, clock } from '../lib/fmt';

const CATS: { id: string; label: string; icon: IconName }[] = [
  { id: 'forex', label: 'Forex', icon: 'swap' },
  { id: 'crypto', label: 'Crypto', icon: 'bolt' },
  { id: 'metals', label: 'Gold', icon: 'layers' },
  { id: 'stocks', label: 'Stocks', icon: 'candle' },
];

export function PortfolioCard() {
  const p = usePortfolio();
  const s = useSettings();
  const shown = useCountUp(p.value);
  const hide = s.hideBalance;
  return (
    <section className="card portfolio-card">
      <div className="pc-top">
        <small>Total Portfolio Value</small>
        <button className="icon-btn" aria-label={hide ? 'Show balance' : 'Hide balance'} onClick={() => settings.set({ hideBalance: !hide })}><Icon name={hide ? 'eyeOff' : 'eye'} size={18} /></button>
      </div>
      <div className="pc-amount"><b>{hide ? '$ ••••••' : usd(shown)}</b></div>
      <div className="pc-meta">
        {p.empty ? <span className="muted">Add holdings in Wallet to track your value</span> : (
          <>
            <span className={`pill-outline ${p.day >= 0 ? 'up' : 'down'}`}>{hide ? '••••' : `${p.day >= 0 ? '+' : ''}${p.day.toFixed(2)}`} ({p.dayPct >= 0 ? '+' : ''}{p.dayPct.toFixed(1)}%)</span>
            <small className="muted">today</small>
          </>
        )}
      </div>
      {!p.empty && (() => {
        const vals = p.series.map(x => x.v).filter(v => Number.isFinite(v) && v > 0);
        const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
        // Same vertical mapping as Sparkline (3px pad inside a 54px box), so the marker lands on the line's end.
        const y = vals.length > 1 ? (3 + (1 - (vals[vals.length - 1] - lo) / span) * 48) / 54 : 0.5;
        return (
          <div className={`pc-chart ${p.day >= 0 ? 'up' : 'down'}`} aria-hidden="true">
            <Sparkline data={p.series.map(x => x.v)} up={p.day >= 0} w={320} h={54} stroke={2.2} stretch />
            {vals.length > 1 && <i className="pc-dot" style={{ top: `${(y * 100).toFixed(2)}%` }} />}
          </div>
        );
      })()}
      <div className="cat-row">
        {CATS.map((c, i) => (
          <button key={c.id} className="cat" style={{ animationDelay: `${i * 70}ms` }} onClick={() => nav.goMarkets(c.id)}>
            <span className="cat-ico"><Icon name={c.icon} size={22} sw={2} /></span>
            <small>{c.label}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

function PromoCarousel() {
  const { d, acct } = useAccount();
  return (
    <div className="promo-scroll">
      <button className="promo yellow" onClick={() => nav.push('plans')}>
        <span className="promo-badge"><Icon name="trophy" size={12} sw={2.6} /> PRO</span>
        <b>Go Pro. No ads, more signals</b>
        <small>See plans and pricing</small>
        <span className="promo-go"><Icon name="chevR" size={18} sw={2.8} /></span>
        <i className="shine" />
      </button>
      <button className="promo ink" onClick={() => nav.push('analyse')}>
        <span className="promo-badge"><Icon name="sparkle" size={12} sw={2.6} /> NEW · AI</span>
        <b>AI Analyse any market</b>
        <small>Bias, levels and scenarios in seconds</small>
        <span className="promo-go"><Icon name="chevR" size={18} sw={2.8} /></span>
        <i className="shine" />
      </button>
      <button className="promo yellow" onClick={() => nav.switchMode('demo')}>
        <span className="promo-badge"><i className="live-dot" /> DEMO ARENA</span>
        <b>Practice with virtual {usd(d.start, 0)}</b>
        <small>Equity {usd(acct.equity)} · {d.positions.length} open</small>
        <span className="promo-go"><Icon name="chevR" size={18} sw={2.8} /></span>
        <i className="shine" />
      </button>
      <button className="promo cream" onClick={() => nav.push('learn')}>
        <span className="promo-badge dark">LEARN</span>
        <b>6 lessons in 20 minutes</b>
        <small>Pips, leverage, orders, risk</small>
        <span className="promo-go"><Icon name="chevR" size={18} sw={2.8} /></span>
      </button>
      <button className="promo ink" onClick={() => nav.sheet('alert', {})}>
        <span className="promo-badge">ALERTS</span>
        <b>Get pinged at your price</b>
        <small>Set one in 10 seconds</small>
        <span className="promo-go"><Icon name="chevR" size={18} sw={2.8} /></span>
      </button>
    </div>
  );
}

function GuestBanner() {
  return (
    <section className="guest-banner">
      <span className="gb-ico"><Icon name="lock" size={20} sw={2.4} /></span>
      <span className="gb-text"><b>You are browsing as a guest</b><small>Sign in to unlock markets, demo trading, AI Analyse and alerts.</small></span>
      <button onClick={() => nav.push('auth', { mode: 'signin' })}>Sign in</button>
    </section>
  );
}

export function Home() {
  const s = useSettings();
  const m = useMarket();
  const live = useLiveData();
  const quotes = m.quotes;
  const movers = useMemo(() => [...Object.values(quotes)].sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 6), [quotes]);
  const breadth = useMemo(() => {
    const all = Object.values(quotes); const up = all.filter(q => q.change >= 0).length;
    return { up, down: all.length - up, value: (up - (all.length - up)) / all.length };
  }, [quotes]);
  const news = useMemo(() => stories().slice(0, 3), [quotes, live.newsUpdatedAt]);
  const events = useMemo(() => calendar().slice(0, 3), [live.calendarUpdatedAt]);
  const guest = useIsGuest();
  const watch = s.watch.filter(w => quotes[w]).slice(0, 5);
  // Warm the chart cache for the markets people are most likely to open next.
  useEffect(() => {
    const run = () => ['XAU/USD', 'EUR/USD', 'BTC/USD', ...s.watch].filter((x, k, all) => all.indexOf(x) === k).slice(0, 4).forEach(x => prefetchCandles(x));
    const w = window as any;
    const id = typeof w.requestIdleCallback === 'function' ? w.requestIdleCallback(run, { timeout: 3000 }) : window.setTimeout(run, 1200);
    return () => { if (typeof w.cancelIdleCallback === 'function') w.cancelIdleCallback(id); else window.clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const name = s.profile?.name?.split(' ')[0] ?? 'trader';
  const mood = breadth.value > 0.35 ? 'Greed' : breadth.value > 0.1 ? 'Optimistic' : breadth.value < -0.35 ? 'Fear' : breadth.value < -0.1 ? 'Cautious' : 'Neutral';

  return (
    <div className="page-scroll">
      <TopBar />
      {guest && <GuestBanner />}
      <div className="hero-copy">
        <small>{greeting()}, {name} 👋</small>
        <h1>Invest Smart, Grow Financially</h1>
      </div>
      <PortfolioCard />

      <div className="actions-row">
        <RoundAction icon="down" label="Trade" onClick={() => nav.sheet('dpicker', { plan: true })} />
        <RoundAction icon="bell" label="Alert" onClick={() => nav.sheet('alert', {})} />
        <RoundAction icon="swap" label="Convert" onClick={() => nav.sheet('converter')} />
        <RoundAction icon="grid" label="Tools" onClick={() => nav.push('tools')} />
      </div>

      <PromoCarousel />

      <SectionHead title="Your Watchlist" action="Edit" onAction={() => nav.goMarkets('watch')} />
      <div className="list card-list">
        {watch.length ? watch.map(w => <AssetRow key={w} sym={w} />) : <Empty icon="star" title="Nothing watched yet" text="Tap the star on any market to pin it here." action="Browse markets" onAction={() => nav.tab('markets')} />}
      </div>
      <AdSlot slot="home" />

      <SectionHead title="Market pulse" sub={`${breadth.up} up · ${breadth.down} down`} action="Heatmap" onAction={() => nav.push('heatmap')} />
      <section className="card pulse-card">
        <div className="pulse-gauge"><Gauge value={breadth.value} label={mood} /></div>
        <div className="pulse-stats"><Stat label="Breadth" value={`${Math.round((breadth.up / (breadth.up + breadth.down)) * 100)}% green`} tone={breadth.value >= 0 ? 'up' : 'down'} /><Stat label="Top mover" value={movers[0].sym} /><Stat label="Move" value={`${movers[0].change >= 0 ? '+' : ''}${movers[0].change.toFixed(2)}%`} tone={movers[0].change >= 0 ? 'up' : 'down'} /></div>
      </section>

      <SectionHead title="Top movers" sub="Last 24 hours" />
      <div className="mover-scroll">
        {movers.map(q => (
          <button key={q.sym} className="mover" onClick={() => nav.push('asset', { sym: q.sym })}>
            <AssetIcon sym={q.sym} size={36} />
            <b>{q.sym}</b>
            <Sparkline data={q.spark} up={q.change >= 0} w={96} h={36} />
            <Delta v={q.change} />
          </button>
        ))}
      </div>

      <SectionHead title="Coming up" action="Calendar" onAction={() => nav.push('calendar')} />
      <div className="list card-list">
        {events.map(e => (
          <button key={e.id} className="event-row" onClick={() => nav.push('calendar')}>
            <span className={`impact-dot ${e.impact.toLowerCase()}`} />
            <span className="ev-name"><b>{e.title}</b><small>{e.ccy} · {dayLabel(e.ts)} {clock(e.ts)}</small></span>
            <span className={`tag ${e.impact.toLowerCase()}`}>{e.impact}</span>
          </button>
        ))}
      </div>

      <SectionHead title="Headlines" action="Newsroom" onAction={() => nav.push('news')} />
      <div className="list card-list">
        {news.map(n => (
          <button key={n.id} className="news-row" onClick={() => nav.sheet('news', { id: n.id })}>
            <AssetIcon sym={n.sym} size={40} />
            <span><b>{n.title}</b><small>{n.tag} · {n.mins}m ago</small></span>
          </button>
        ))}
      </div>

      <Adsterra300x250 />

      <section className="card insight-card">
        <span className="insight-ico"><Icon name="sparkle" size={22} /></span>
        <div><b>Looking for ideas?</b><small>Compare any two markets side by side, or scan the heatmap.</small></div>
        <Button size="sm" kind="dark" onClick={() => nav.push('compare')}>Compare</Button>
      </section>
      <p className="fine">Indicative live prices from Biquote and Yahoo Finance. Demo trades use virtual money. Not financial advice.</p>
    </div>
  );
}

