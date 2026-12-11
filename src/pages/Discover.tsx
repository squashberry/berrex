import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { UpgradeCard } from './Plans';
import { AssetIcon, Button, Chips, Empty, PageHeader, SectionHead, Segmented, Delta, Confetti, Field, useCountUp, Stat } from '../ui/kit';
import { Icon, type IconName } from '../lib/icons';
import { useWidth } from '../ui/charts';
import { calendar, LESSONS, stories } from '../engine/content';
import { useLiveData } from '../engine/live';
import { BY_SYM, INSTRUMENTS } from '../engine/instruments';
import { fmtPrice, getSeries, toUsd, useMarket, RANGES, type Range } from '../engine/market';
import { nav } from '../store/nav';
import { settings, useSettings } from '../store/settings';
import { clock, dayLabel, usd, ago } from '../lib/fmt';

/* ───────── News ───────── */
export function News() {
  const { quotes } = useMarket();
  const live = useLiveData();
  const all = useMemo(() => stories(), [quotes, live.newsUpdatedAt]);
  const [tag, setTag] = useState('All');
  const tags = ['All', ...Array.from(new Set(all.map(s => s.tag)))];
  const list = all.filter(s => tag === 'All' || s.tag === tag);
  const [hero, ...rest] = list;
  return (
    <div className="page-scroll">
      <PageHeader title="Newsroom" sub="Generated from the live feed" />
      <Chips options={tags.map(t => ({ id: t, label: t }))} value={tag} onChange={setTag} />
      {hero && (
        <button className="feature-story" onClick={() => nav.sheet('news', { id: hero.id })}>
          <span className="promo-badge dark">{hero.tag.toUpperCase()}</span>
          <h2>{hero.title}</h2>
          <p>{hero.body.split('\n')[0]}</p>
          <span className="fs-foot"><AssetIcon sym={hero.sym} size={30} /><small>{hero.mins}m ago · {hero.read} min read</small><Icon name="chevR" size={18} sw={2.6} /></span>
          <i className="shine" />
        </button>
      )}
      <div className="list card-list">
        {rest.map(n => (
          <button key={n.id} className="news-row" onClick={() => nav.sheet('news', { id: n.id })}>
            <AssetIcon sym={n.sym} size={42} />
            <span><b>{n.title}</b><small>{n.tag} · {n.mins}m ago · <em className={`imp ${n.impact.toLowerCase()}`}>{n.impact}</em></small></span>
          </button>
        ))}
      </div>
      <p className="fine">Headlines are written automatically from simulated prices and are not real news.</p>
    </div>
  );
}

/* ───────── Calendar ───────── */
function Countdown({ ts }: { ts: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((ts - now) / 1000));
  const p = (n: number) => String(n).padStart(2, '0');
  return <span className="countdown">{p(Math.floor(s / 3600))}<i>h</i> {p(Math.floor((s % 3600) / 60))}<i>m</i> {p(s % 60)}<i>s</i></span>;
}
export function Calendar() {
  const [impact, setImpact] = useState('All');
  const [ccy, setCcy] = useState('All');
  const live = useLiveData();
  const events = useMemo(() => calendar(), [live.calendarUpdatedAt]);
  const next = events.find(e => e.impact === 'High' && e.ts > Date.now());
  const list = events.filter(e => (impact === 'All' || e.impact === impact) && (ccy === 'All' || e.ccy === ccy));
  const groups = list.reduce<Record<string, typeof list>>((a, e) => { (a[dayLabel(e.ts)] ??= []).push(e); return a; }, {});
  const ccys = ['All', ...Array.from(new Set(events.map(e => e.ccy)))];
  return (
    <div className="page-scroll">
      <PageHeader title="Calendar" sub="Illustrative schedule" />
      {next && (
        <section className="card countdown-card">
          <small>Next high-impact event</small><b>{next.title}</b>
          <Countdown ts={next.ts} />
          <span className="tag high">{next.ccy} · {clock(next.ts)} UTC</span>
        </section>
      )}
      <Chips options={['All', 'High', 'Medium', 'Low'].map(x => ({ id: x, label: x }))} value={impact} onChange={setImpact} />
      <Chips options={ccys.map(x => ({ id: x, label: x }))} value={ccy} onChange={setCcy} />
      {!list.length && <Empty icon="calendar" title="Nothing scheduled" text="No events match these filters." />}
      {Object.entries(groups).map(([day, evs]) => (
        <div key={day}>
          <h3 className="group-title">{day}</h3>
          <div className="list card-list">
            {evs.map(e => (
              <button key={e.id} className="event-row" onClick={() => nav.sheet('alert', { sym: INSTRUMENTS.find(i => i.base === e.ccy || i.quote === e.ccy)?.sym })}>
                <span className={`impact-dot ${e.impact.toLowerCase()}`} />
                <span className="ev-name"><b>{e.title}</b><small>{e.ccy} · {clock(e.ts)} UTC</small></span>
                <span className={`tag ${e.impact.toLowerCase()}`}>{e.impact}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="fine">This is a recurring example schedule to show how the tool works. Always verify dates with an official economic calendar.</p>
    </div>
  );
}

/* ───────── Learn ───────── */
export function Learn() {
  const { lessons } = useSettings();
  const pct = (lessons.length / LESSONS.length) * 100;
  return (
    <div className="page-scroll">
      <PageHeader title="Learn forex" sub="Bite-size lessons with quizzes" />
      <section className="card learn-hero">
        <div className="ring" style={{ ['--p' as any]: `${pct}%` }}><b>{lessons.length}/{LESSONS.length}</b></div>
        <div><b>{lessons.length === LESSONS.length ? 'All lessons complete 🎉' : 'Keep your streak going'}</b><small>Each lesson takes 3 to 4 minutes.</small></div>
      </section>
      <div className="lesson-grid">
        {LESSONS.map((l, k) => {
          const done = lessons.includes(l.id);
          return (
            <button key={l.id} className={done ? 'lesson done' : 'lesson'} onClick={() => nav.push('lesson', { id: l.id })} style={{ animationDelay: `${k * 50}ms` }}>
              <span className="lesson-ico"><Icon name={l.icon as IconName} size={22} /></span>
              <b>{l.title}</b><small>{l.blurb}</small>
              <span className="lesson-foot">{done ? <><Icon name="check" size={14} sw={3} /> Completed</> : `${l.mins} min`}</span>
            </button>
          );
        })}
      </div>
      <UpgradeCard plan="pro" icon="book" title="Unlock the full library" text="More lessons, quizzes and strategy guides." />
    </div>
  );
}

export function Lesson({ params }: { params: { id: string } }) {
  const l = LESSONS.find(x => x.id === params.id)!;
  const done = useSettings().lessons.includes(l.id);
  const [pick, setPick] = useState<number | null>(null);
  const [burst, setBurst] = useState(0);
  const q = l.quiz[0];
  const answer = (k: number) => {
    if (pick !== null) return;
    setPick(k);
    if (k === q.answer) {
      setBurst(b => b + 1);
      if (!done) settings.set(s => ({ lessons: [...s.lessons, l.id] }));
    }
  };
  return (
    <div className="page-scroll">
      <PageHeader title={l.title} sub={`${l.mins} min lesson`} />
      <div className="lesson-art"><span><Icon name={l.icon as IconName} size={40} sw={1.8} /></span></div>
      {l.sections.map((s, k) => <section key={k} className="card prose" style={{ animationDelay: `${k * 80}ms` }}><h3>{s.h}</h3><p>{s.p}</p></section>)}
      <h3 className="group-title">Quick check</h3>
      <section className="card quiz">
        <b>{q.q}</b>
        {q.options.map((o, k) => (
          <button key={k} className={pick === null ? 'opt' : k === q.answer ? 'opt right' : k === pick ? 'opt wrong' : 'opt dim'} onClick={() => answer(k)}>
            <span>{o}</span>{pick !== null && k === q.answer && <Icon name="check" size={18} sw={3} />}{pick === k && k !== q.answer && <Icon name="x" size={18} sw={3} />}
          </button>
        ))}
        {pick !== null && <p className="why">{pick === q.answer ? 'Correct! ' : 'Not quite. '}{q.why}</p>}
        {pick !== null && pick !== q.answer && <Button kind="soft" size="sm" onClick={() => setPick(null)}>Try again</Button>}
        {burst > 0 && <Confetti burst={burst} />}
      </section>
      {(done || pick === q.answer) && <Button full icon="book" onClick={() => nav.pop()}>Back to lessons</Button>}
    </div>
  );
}

/* ───────── Tools hub ───────── */
const TOOLS: { id: string; title: string; sub: string; icon: IconName; go: () => void; tone?: string }[] = [
  { id: 'ai', title: 'AI Analyse', sub: 'Instant read on any market', icon: 'sparkle', go: () => nav.push('analyse'), tone: 'y' },
  { id: 'risk', title: 'Risk calculator', sub: 'Size, pip value, margin', icon: 'calc', go: () => nav.push('risk'), tone: 'y' },
  { id: 'conv', title: 'Converter', sub: 'Any currency pair', icon: 'swap', go: () => nav.sheet('converter') },
  { id: 'heat', title: 'Heatmap', sub: 'Strength at a glance', icon: 'grid', go: () => nav.push('heatmap') },
  { id: 'cmp', title: 'Compare', sub: 'Two markets, one chart', icon: 'markets', go: () => nav.push('compare') },
  { id: 'cal', title: 'Calendar', sub: 'Macro events', icon: 'calendar', go: () => nav.push('calendar') },
  { id: 'alr', title: 'Alerts', sub: 'Price triggers', icon: 'bell', go: () => nav.push('alerts') },
  { id: 'news', title: 'Newsroom', sub: 'Feed-driven stories', icon: 'news', go: () => nav.push('news') },
  { id: 'learn', title: 'Learn', sub: '6 quick lessons', icon: 'book', go: () => nav.push('learn') },
];
export function ToolsHub() {
  return (
    <div className="page-scroll">
      <PageHeader title="Tools" sub="Everything for your trading desk" />
      <button className="promo yellow wide" onClick={() => nav.switchMode('demo')}>
        <span className="promo-badge"><i className="live-dot" /> DEMO ARENA</span><b>Practice trades with virtual money</b><small>Market, limit and stop orders</small><span className="promo-go"><Icon name="chevR" size={18} sw={2.8} /></span><i className="shine" />
      </button>
      <div className="tool-grid">
        {TOOLS.map((t, k) => (
          <button key={t.id} className={`tool card ${t.tone ?? ''}`} onClick={t.go} style={{ animationDelay: `${k * 45}ms` }}>
            <span className="tool-ico"><Icon name={t.icon} size={24} /></span><b>{t.title}</b><small>{t.sub}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ───────── Risk calculator ───────── */
function PairSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <select className="input select" value={value} onChange={e => onChange(e.target.value)} aria-label="Market">{INSTRUMENTS.map(i => <option key={i.sym} value={i.sym}>{i.sym} · {i.name}</option>)}</select>;
}
export function RiskCalc() {
  const [tab, setTab] = useState<'size' | 'pip' | 'margin'>('size');
  const [sym, setSym] = useState('EUR/USD');
  const [bal, setBal] = useState(10000);
  const [risk, setRisk] = useState(1);
  const [stop, setStop] = useState(30);
  const [lots, setLots] = useState(1);
  const [lev, setLev] = useState(100);
  const { quotes } = useMarket();
  const i = BY_SYM[sym];
  const pipPerLot = i.pip * i.lotSize * toUsd(i.quote, quotes);
  const riskUsd = (bal * risk) / 100;
  const sizeLots = stop > 0 ? riskUsd / (stop * pipPerLot) : 0;
  const px = quotes[sym].price;
  const notional = i.cat === 'forex' ? lots * i.lotSize * toUsd(i.base, quotes) : lots * i.lotSize * px * toUsd(i.quote, quotes);
  const pipUnit = i.cat === 'forex' ? 'pip' : 'point';
  const shown = useCountUp(sizeLots, 400);
  let body: ReactNode;
  if (tab === 'size') body = (
    <>
      <Field label="Account balance (USD)"><input className="input" inputMode="decimal" value={bal} onChange={e => setBal(Number(e.target.value) || 0)} /></Field>
      <div className="two-col"><Field label="Risk per trade (%)"><input className="input" inputMode="decimal" value={risk} onChange={e => setRisk(Number(e.target.value) || 0)} /></Field><Field label={`Stop (${pipUnit}s)`}><input className="input" inputMode="decimal" value={stop} onChange={e => setStop(Number(e.target.value) || 0)} /></Field></div>
      <div className="chip-wrap">{[0.5, 1, 2, 3].map(r => <button key={r} className={risk === r ? 'chip on' : 'chip'} onClick={() => setRisk(r)}>{r}%</button>)}</div>
      <section className="card result"><small>Suggested position size</small><b>{shown.toFixed(2)} <i>{i.sizeLabel}</i></b>
        <div className="result-grid"><Stat label="Risk amount" value={usd(riskUsd)} /><Stat label="Units" value={(sizeLots * i.lotSize).toLocaleString(undefined, { maximumFractionDigits: 2 })} /><Stat label={`Value / ${pipUnit} / ${i.sizeLabel.replace(/s$/, '')}`} value={usd(pipPerLot)} /></div></section>
    </>
  );
  else if (tab === 'pip') body = (
    <>
      <Field label={`Size (${i.sizeLabel})`}><input className="input" inputMode="decimal" value={lots} onChange={e => setLots(Number(e.target.value) || 0)} /></Field>
      <section className="card result"><small>Value of 1 {pipUnit}</small><b>{usd(pipPerLot * lots)}</b>
        <div className="result-grid"><Stat label="10 pips" value={usd(pipPerLot * lots * 10)} /><Stat label="50 pips" value={usd(pipPerLot * lots * 50)} /><Stat label="100 pips" value={usd(pipPerLot * lots * 100)} /></div></section>
    </>
  );
  else body = (
    <>
      <div className="two-col"><Field label={`Size (${i.sizeLabel})`}><input className="input" inputMode="decimal" value={lots} onChange={e => setLots(Number(e.target.value) || 0)} /></Field>
        <Field label="Leverage"><select className="input select" value={lev} onChange={e => setLev(Number(e.target.value))}>{[5, 10, 20, 30, 50, 100, 200].map(l => <option key={l} value={l}>1:{l}</option>)}</select></Field></div>
      <section className="card result"><small>Required margin</small><b>{usd(notional / lev)}</b>
        <div className="result-grid"><Stat label="Notional" value={usd(notional, 0)} /><Stat label="Price" value={fmtPrice(sym, px)} /><Stat label="Leverage" value={`1:${lev}`} /></div></section>
    </>
  );
  return (
    <div className="page-scroll">
      <PageHeader title="Risk calculator" sub="Plan before you trade" />
      <Segmented value={tab} onChange={setTab} options={[{ id: 'size', label: 'Position size' }, { id: 'pip', label: 'Pip value' }, { id: 'margin', label: 'Margin' }]} />
      <Field label="Market"><PairSelect value={sym} onChange={setSym} /></Field>
      {body}
      <div style={{ height: 6 }} />
      <Button full kind="dark" icon="up" onClick={() => nav.push('trade', { sym, side: 'buy' })}>Plan a trade on {sym}</Button>
    </div>
  );
}

/* ───────── Heatmap ───────── */
const CCYS = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD'];
export function Heatmap() {
  const { quotes } = useMarket();
  const strength = useMemo(() => CCYS.map(c => {
    const xs = INSTRUMENTS.filter(i => i.cat === 'forex' && (i.base === c || i.quote === c)).map(i => (i.base === c ? 1 : -1) * quotes[i.sym].change);
    return { c, v: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0 };
  }).sort((a, b) => b.v - a.v), [quotes]);
  const max = Math.max(...strength.map(s => Math.abs(s.v)), 0.01);
  const [cat, setCat] = useState('all');
  const tiles = INSTRUMENTS.filter(i => cat === 'all' || i.cat === cat);
  return (
    <div className="page-scroll">
      <PageHeader title="Heatmap" sub="Strength across markets" />
      <h3 className="group-title">Currency strength</h3>
      <section className="card strength">
        {strength.map((s, k) => (
          <div key={s.c} className="str-row">
            <b>{s.c}</b>
            <div className="str-track"><i className={s.v >= 0 ? 'up' : 'down'} style={{ width: `${Math.max(4, (Math.abs(s.v) / max) * 100)}%`, animationDelay: `${k * 50}ms` }} /></div>
            <small className={s.v >= 0 ? 'up' : 'down'}>{s.v >= 0 ? '+' : ''}{s.v.toFixed(2)}</small>
          </div>
        ))}
      </section>
      <h3 className="group-title">Market map</h3>
      <Chips options={['all', 'forex', 'crypto', 'metals', 'stocks'].map(x => ({ id: x, label: x === 'all' ? 'All' : x[0].toUpperCase() + x.slice(1) }))} value={cat} onChange={setCat} />
      <div className="heat">
        {tiles.map(i => {
          const ch = quotes[i.sym].change, a = Math.min(1, Math.abs(ch) / 2.4);
          return (
            <button key={i.sym} className="heat-tile" style={{ background: ch >= 0 ? `rgba(34,176,75,${0.14 + a * 0.7})` : `rgba(229,32,32,${0.14 + a * 0.7})`, color: a > 0.5 ? '#fff' : 'var(--ink)' }} onClick={() => nav.push('asset', { sym: i.sym })}>
              <b>{i.sym.replace('/USD', '')}</b><small>{ch >= 0 ? '+' : ''}{ch.toFixed(2)}%</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ───────── Alerts page ───────── */
export function AlertsPage() {
  const s = useSettings();
  const { quotes } = useMarket();
  const active = s.alerts.filter(a => !a.firedAt), fired = s.alerts.filter(a => a.firedAt);
  const del = (id: string) => settings.set(x => ({ alerts: x.alerts.filter(a => a.id !== id) }));
  const row = (a: (typeof s.alerts)[number]) => {
    const q = quotes[a.sym];
    const dist = ((a.price / q.price - 1) * 100);
    return (
      <div key={a.id} className="alert-row">
        <AssetIcon sym={a.sym} size={42} />
        <button onClick={() => nav.sheet('alert', { sym: a.sym, id: a.id })}><b>{a.sym} {a.cond === 'above' ? '≥' : '≤'} {fmtPrice(a.sym, a.price)}</b><small>{a.firedAt ? `Triggered ${ago(a.firedAt)}` : `${dist >= 0 ? '+' : ''}${dist.toFixed(2)}% away · now ${fmtPrice(a.sym, q.price)}`}</small></button>
        <button className="icon-btn" aria-label="Delete alert" onClick={() => del(a.id)}><Icon name="trash" size={18} /></button>
      </div>
    );
  };
  return (
    <div className="page-scroll">
      <PageHeader title="Price alerts" sub={`${active.length} active`} right={<button className="circle-btn y" onClick={() => nav.sheet('alert', {})} aria-label="New alert"><Icon name="plus" size={20} sw={2.6} /></button>} />
      {!s.alerts.length && <Empty icon="bell" title="No alerts yet" text="Get a notification the moment a market crosses your price." action="Create alert" onAction={() => nav.sheet('alert', {})} />}
      {active.length > 0 && <><h3 className="group-title">Active</h3><div className="list card-list">{active.map(row)}</div></>}
      <UpgradeCard plan="plus" icon="bolt" title="Automatic signal alerts" text="Get notified when a high-strength setup appears." />
      {fired.length > 0 && <><h3 className="group-title">Triggered</h3><div className="list card-list">{fired.map(row)}</div><Button kind="ghost" size="sm" onClick={() => settings.set(x => ({ alerts: x.alerts.filter(a => !a.firedAt) }))}>Clear triggered</Button></>}
    </div>
  );
}

/* ───────── Compare ───────── */
export function Compare({ params }: { params: { a?: string } }) {
  const [a, setA] = useState(params.a ?? 'EUR/USD');
  const [b, setB] = useState(params.a === 'BTC/USD' ? 'ETH/USD' : 'BTC/USD');
  const [range, setRange] = useState<Range>('1M');
  const [ref, w] = useWidth<HTMLDivElement>();
  useMarket();
  const norm = (sym: string) => { const s = getSeries(sym, range); return s.map(x => (x.v / s[0].v - 1) * 100); };
  const A = norm(a), B = norm(b);
  const all = [...A, ...B], min = Math.min(...all, 0), max = Math.max(...all, 0), r = max - min || 1;
  const H = 220;
  const path = (d: number[]) => d.map((v, k) => `${k ? 'L' : 'M'}${((k / (d.length - 1)) * (w - 8) + 4).toFixed(1)} ${(12 + (1 - (v - min) / r) * (H - 28)).toFixed(1)}`).join(' ');
  const zero = 12 + (1 - (0 - min) / r) * (H - 28);
  return (
    <div className="page-scroll">
      <PageHeader title="Compare" sub="Normalised performance" />
      <div className="two-col"><Field label="Market A"><PairSelect value={a} onChange={setA} /></Field><Field label="Market B"><PairSelect value={b} onChange={setB} /></Field></div>
      <section className="card compare-card">
        <div className="legend"><span><i style={{ background: '#111' }} />{a} <Delta v={A.at(-1)!} plain /></span><span><i style={{ background: '#FFC700' }} />{b} <Delta v={B.at(-1)!} plain /></span></div>
        <div ref={ref} className="compare-chart"><svg width={w} height={H}>
          <line x1="0" x2={w} y1={zero} y2={zero} stroke="var(--line)" strokeDasharray="3 5" />
          <path d={path(B)} fill="none" stroke="#FFC700" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="area-line" />
          <path d={path(A)} fill="none" stroke="var(--ink)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="area-line" />
        </svg></div>
        <Chips options={RANGES.map(x => ({ id: x, label: x }))} value={range} onChange={setRange} />
      </section>
      <p className="fine">Both series are rebased to 0% at the start of the selected range.</p>
    </div>
  );
}

export { SectionHead };
