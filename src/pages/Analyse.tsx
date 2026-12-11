import { useEffect, useRef, useState } from 'react';
import { UpgradeCard } from './Plans';
import { AssetIcon, Button, Chips, Delta, Empty, LivePrice, PageHeader, SectionHead } from '../ui/kit';
import { Icon } from '../lib/icons';
import { INSTRUMENTS, BY_SYM } from '../engine/instruments';
import { fmtPrice, useMarket } from '../engine/market';
import { AI_TFS, aiState, buildRequest, checkDailyLimit, nextUtcMidnight, type DailyLimit, cachedAnalysis, rememberAnalysis, requestAnalysis, useAiState, type AiTF, type AnalysisResult } from '../engine/ai';
import { nav, useNav } from '../store/nav';
import { SheetHead } from '../sheets/Sheets';
import { toast } from '../store/toast';
import { ago } from '../lib/fmt';
import { DAILY_AI_LIMITS, usePlan } from '../engine/plans';

const STEPS = ['Reading price action', 'Scanning indicators', 'Mapping support & resistance', 'Weighing scenarios', 'Writing the brief'];

/** Animated AI orb used on the page, buttons and cards */
export function AiOrb({ size = 120, busy }: { size?: number; busy?: boolean }) {
  return (
    <span className={busy ? 'ai-orb busy' : 'ai-orb'} style={{ width: size, height: size }} aria-hidden="true">
      <i className="ao1" /><i className="ao2" /><i className="ao3" />
      <span className="core"><Icon name="sparkle" size={size * 0.38} sw={2.2} /></span>
    </span>
  );
}

/** Small tappable entry card, reused on Asset / Home / Demo */
export function AiEntry({ sym, compact }: { sym?: string; compact?: boolean }) {
  const go = () => { if (sym) aiState.set({ sym }); nav.push('analyse', sym ? { sym } : undefined); };
  if (compact) return <button className="ai-chip" onClick={go}><Icon name="sparkle" size={16} sw={2.4} /> AI Analyse</button>;
  return (
    <button className="ai-entry" onClick={go}>
      <AiOrb size={52} />
      <span><b>AI Analyse{sym ? ` · ${sym}` : ''}</b><small>{sym ? 'Get a full read on this market' : 'Pick any market for an instant read'}</small></span>
      <span className="ai-go"><Icon name="chevR" size={18} sw={2.8} /></span>
      <i className="shine" />
    </button>
  );
}

function useNow(ms = 1000) {
  const [n, setN] = useState(() => Date.now());
  useEffect(() => {
    let timer: number | undefined;
    let disposed = false;

    // The browser may throttle timers while the tab is hidden or the phone is
    // locked. The validity deadline is absolute, so resync from the clock
    // whenever the page becomes active again.
    const sync = () => setN(Date.now());
    const schedule = () => {
      if (disposed) return;
      if (timer !== undefined) window.clearTimeout(timer);
      const untilNextTick = ms - (Date.now() % ms) + 4;
      timer = window.setTimeout(() => {
        sync();
        schedule();
      }, untilNextTick);
    };
    const resume = () => {
      sync();
      schedule();
    };

    sync();
    schedule();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('pageshow', resume);

    return () => {
      disposed = true;
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
      window.removeEventListener('pageshow', resume);
    };
  }, [ms]);
  return n;
}
const mmss = (ms: number) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

export function Analyse({ params }: { params: { sym?: string } }) {
  const st = useAiState();
  const plan = usePlan();
  const dailyLimit = DAILY_AI_LIMITS[plan];
  const { quotes } = useMarket();
  const { mode } = useNav();
  const [phase, setPhase] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [step, setStep] = useState(0);
  const [res, setRes] = useState<AnalysisResult | null>(null);
  const [errorMessage, setErrorMessage] = useState('Something went wrong while analysing. Try again.');
  const ctl = useRef<AbortController | null>(null);
  const now = useNow();

  useEffect(() => { if (params?.sym && BY_SYM[params.sym]) aiState.set({ sym: params.sym }); }, [params?.sym]);
  useEffect(() => {
    const c = cachedAnalysis(st.sym, st.tf);
    setRes(c ?? null); setPhase(c ? 'done' : 'idle');
    return () => ctl.current?.abort();
  }, [st.sym, st.tf]);
  useEffect(() => {
    if (phase !== 'running') return;
    setStep(0);
    const t = window.setInterval(() => setStep(x => Math.min(x + 1, STEPS.length - 1)), 620);
    return () => window.clearInterval(t);
  }, [phase]);

  const run = async () => {
    const lim = checkDailyLimit();
    if (lim.blocked) { nav.sheet('ailimit', lim); return; }
    ctl.current?.abort(); const c = new AbortController(); ctl.current = c;
    setPhase('running');
    try {
      const r = await requestAnalysis(buildRequest(st.sym, st.tf, c.signal));
      if (c.signal.aborted) return;
      rememberAnalysis(r); setRes(r); setPhase('done');
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      if (e?.code === 'daily_limit') { setPhase(res ? 'done' : 'idle'); nav.sheet('ailimit', e.info ?? checkDailyLimit()); return; }
      const message = e instanceof Error ? e.message : 'Try again in a moment.';
      setErrorMessage(message);
      setPhase('error'); toast.push({ title: 'Analysis failed', body: message, tone: 'bad', icon: 'info' });
    }
  };
  const cancel = () => { ctl.current?.abort(); setPhase(res ? 'done' : 'idle'); };

  const i = BY_SYM[st.sym], q = quotes[st.sym];
  const live = phase === 'done' && res;
  const expired = !!live && (!Number.isFinite(res!.validUntil) || res!.validUntil <= res!.at || now >= res!.validUntil);
  const act = live && res!.action !== 'wait' && !expired ? res!.action : null;
  const pipsOf = (a: number, b: number) => Math.max(1, Math.round(Math.abs(a - b) / i.pip));
  const slPips = live ? pipsOf(res!.levels.entry, res!.levels.stopLoss) : 0;
  const tpPips = live ? pipsOf(res!.levels.entry, res!.levels.takeProfit) : 0;
  const openDemo = () => {
    const side = res!.action as 'buy' | 'sell';
    const go = () => nav.sheet('dorder', { sym: st.sym, side, slPips, tpPips });
    if (mode === 'demo') go(); else { nav.switchMode('demo'); window.setTimeout(go, 1350); }
  };
  const label = phase === 'running' ? 'Analysing…' : phase === 'done' ? 'Re-analyse' : 'Analyse now';

  return (
    <div className="page-scroll with-bar ai-page">
      <PageHeader title="AI Analyse" sub={`${dailyLimit} analyses per day · resets at midnight UTC`} right={<button className="circle-btn" onClick={() => nav.sheet('aiinfo')} aria-label="About AI Analyse"><Icon name="info" size={19} /></button>} />

      <button className="ai-pair card" onClick={() => nav.sheet('apicker')} disabled={phase === 'running'}>
        <AssetIcon sym={st.sym} size={46} />
        <span className="ar-name"><small>Market</small><b>{i.name}</b></span>
        <span className="ar-price"><b><LivePrice sym={st.sym} /></b><Delta v={q.change} plain /></span>
        <Icon name="chevD" size={18} sw={2.6} />
      </button>
      <div className="ai-tf">
        <small>Analyse for my timeframe</small>
        <Chips value={st.tf} onChange={(tf: AiTF) => aiState.set({ tf })} options={AI_TFS.map(t => ({ id: t.id, label: t.label }))} />
      </div>

      {phase === 'idle' && (
        <section className="ai-hero">
          <AiOrb size={150} />
          <h2>Ready when you are</h2>
          <p>Get a clear Buy, Sell or Wait call for {st.sym} on the {AI_TFS.find(t => t.id === st.tf)!.label} chart, with strength, levels and a validity timer.</p>
          <div className="ai-bullets"><span><Icon name="bolt" size={15} /> Buy / Sell / Wait</span><span><Icon name="target" size={15} /> Entry, stop &amp; target</span><span><Icon name="clock" size={15} /> Signal timer</span></div>
        </section>
      )}

      {phase === 'running' && (
        <section className="ai-hero running" aria-live="polite">
          <AiOrb size={150} busy />
          <h2>Analysing {st.sym}…</h2>
          <ul className="ai-steps">{STEPS.map((x, k) => <li key={x} className={k < step ? 'done' : k === step ? 'now' : ''}><i>{k < step ? <Icon name="check" size={12} sw={3.4} /> : null}</i>{x}</li>)}</ul>
          <button className="link-btn" onClick={cancel}>Cancel</button>
        </section>
      )}

      {phase === 'error' && <Empty icon="info" title="Couldn't finish" text={errorMessage} />}
      {live && <Result r={res!} now={now} expired={expired} onRerun={run} />}

      <p className="fine">AI output can be wrong. Educational only, not investment advice.</p>
      <div className="action-bar ai-bar">
        {act ? (
          <>
            <button className={`act ${act}`} onClick={openDemo}><Icon name={act === 'buy' ? 'up' : 'down'} size={20} sw={3} /><span>{act === 'buy' ? 'Buy now' : 'Sell now'}<small>in demo, levels set</small></span></button>
            <button className="act alt" onClick={run}><Icon name="refresh" size={19} sw={2.4} /><span>Re-analyse</span></button>
          </>
        ) : (
          <button className="act ai" style={{ gridColumn: '1 / -1' }} onClick={run} disabled={phase === 'running'}>
            <Icon name={phase === 'done' ? 'refresh' : 'sparkle'} size={20} sw={2.4} /><span>{expired ? 'Signal expired · Re-analyse' : label}</span>
          </button>
        )}
      </div>
    </div>
  );
}

function StrengthMeter({ v, tone }: { v: number; tone: string }) {
  const on = Math.round(v / 10);
  return <span className={`meter ${tone}`} aria-label={`Signal strength ${v}%`}>{Array.from({ length: 10 }, (_, k) => <i key={k} className={k < on ? 'on' : ''} style={{ animationDelay: `${k * 45}ms` }} />)}</span>;
}

function Result({ r, now, expired, onRerun }: { r: AnalysisResult; now: number; expired: boolean; onRerun: () => void }) {
  const i = BY_SYM[r.sym];
  const q = useMarket().quotes[r.sym];
  const tone = r.action === 'buy' ? 'up' : r.action === 'sell' ? 'down' : 'flat';
  const L = r.levels;
  const left = r.validUntil - now, total = Math.max(1, r.validUntil - r.at);
  const frac = Math.max(0, Math.min(1, left / total));
  const side = r.action === 'sell' ? 'sell' : 'buy';
  const unit = i.cat === 'forex' ? 'pips' : 'pts';
  const dist = (n: number) => `${Math.round(Math.abs(n - L.entry) / i.pip).toLocaleString()} ${unit}`;
  const entryPx = L.entry;
  const copy = () => {
    const txt = `${r.action.toUpperCase()} ${r.sym} (${r.tf})\nEntry ${fmtPrice(r.sym, L.entry)}\nSL ${fmtPrice(r.sym, L.stopLoss)}\nTP ${fmtPrice(r.sym, L.takeProfit)}`;
    navigator.clipboard?.writeText(txt).then(() => toast.push({ title: 'Levels copied', tone: 'ok', icon: 'copy' }), () => toast.push({ title: 'Copy not available', tone: 'bad', icon: 'info' }));
  };
  // price ladder (to scale)
  const pts = [L.takeProfit2 ?? L.takeProfit, L.takeProfit, L.entry, L.stopLoss];
  const hi = Math.max(...pts), lo = Math.min(...pts), span = Math.max(1e-9, hi - lo);
  const pos = (v: number) => ((hi - v) / span) * 100;

  return (
    <div className={`ai-result ${expired ? 'stale' : ''}`}>
      <section className={`card ai-call ${tone}`}>
        <div className="av-top">
          <span className="call-tag">{expired ? 'EXPIRED' : r.action === 'wait' ? 'NO TRADE' : 'RISK-CHECKED SETUP'}</span>
          {r.source === 'placeholder' ? <span className="ai-preview">Preview</span> : <span className="ai-preview m">AI assisted</span>}
          <small>{r.sym} · {r.tf}</small>
        </div>
        <div className="call-row">
          <b className="call-word">{r.action === 'buy' ? 'BUY' : r.action === 'sell' ? 'SELL' : 'WAIT'}</b>
          <span>{r.headline}</span>
        </div>
        <div className="call-stats">
          <div><small>Evidence score</small><b>{r.strength}%</b><StrengthMeter v={r.strength} tone={tone} /><small>Rules-based score, not win probability</small></div>
          <div><small>Setup window</small><b>{r.window}</b></div>
          <div><small>Risk / reward</small><b>1 : {r.rr}</b></div>
        </div>
      </section>

      <section className={`card ai-valid ${expired ? 'off' : left < 60000 ? 'low' : ''}`}>
        <span className="valid-ring" style={{ ['--p' as any]: `${frac * 100}%` }}><Icon name="clock" size={22} /></span>
        <div><b>{expired ? 'Signal expired' : 'Signal validity'}</b><small>{expired ? 'Prices moved on. Run a fresh analysis.' : 'Re-check price, spread and event risk before entry.'}</small></div>
        {expired ? <button className="pill-btn" onClick={onRerun}>Refresh</button> : <b className="valid-time">{mmss(left)}</b>}
      </section>

      {r.mtf && (
        <>
          <SectionHead title="Timeframe check" sub="Do the other timeframes agree?" />
          <div className="ai-mtf">
            {r.mtf.map(m => <div key={m.tf} className={`${m.bias} ${m.tf === r.tf ? 'cur' : ''}`}><small>{AI_TFS.find(t => t.id === m.tf)!.label} · {m.relation === 'higher' ? 'Higher' : 'Entry context'}</small><b>{m.bias === 'bullish' ? 'Buy' : m.bias === 'bearish' ? 'Sell' : 'Flat'}</b></div>)}
          </div>
        </>
      )}

      {r.action !== 'wait' && (
        <>
          <SectionHead title="Trade levels" action="Copy" onAction={copy} />
          <div className="card ai-ladder">
            <div className="ladder-rail">
              {([['TP2', L.takeProfit2, 'tp'], ['TP1', L.takeProfit, 'tp'], ['Entry', L.entry, 'en'], ['SL', L.stopLoss, 'sl']] as const).filter(x => x[1] !== undefined).map(([lab, v, k]) => (
                <div key={lab} className={`rung ${k}`} style={{ top: `${pos(v as number)}%` }}><i /><span>{lab}</span></div>
              ))}
            </div>
            <div className="ladder-list">
              <div className="lv entry"><small>Entry · {side === 'buy' ? 'ask' : 'bid'} side</small><b>{fmtPrice(r.sym, entryPx)}</b></div>
              <div className="lv sl"><small>Stop loss · {dist(L.stopLoss)}</small><b>{fmtPrice(r.sym, L.stopLoss)}</b></div>
              <div className="lv tp"><small>Take profit 1 · {dist(L.takeProfit)}</small><b>{fmtPrice(r.sym, L.takeProfit)}</b></div>
              {L.takeProfit2 !== undefined && <div className="lv tp"><small>Take profit 2 · {dist(L.takeProfit2)}</small><b>{fmtPrice(r.sym, L.takeProfit2)}</b></div>}
            </div>
          </div>
        </>
      )}

      <div className="card ai-sr">
        <div><small>Support</small><b className="down">{fmtPrice(r.sym, L.support)}</b></div>
        <span className="sr-bar"><i style={{ left: `${Math.min(96, Math.max(4, ((L.entry - L.support) / Math.max(1e-9, L.resistance - L.support)) * 100))}%` }} /></span>
        <div style={{ textAlign: 'right' }}><small>Resistance</small><b className="up">{fmtPrice(r.sym, L.resistance)}</b></div>
      </div>

      <SectionHead title="Why this setup" />
      <ol className="ai-why">{r.reasons.map(x => <li key={x}><i /> <span>{x}</span></li>)}</ol>
      <p className="ai-sum">{r.summary}</p>

      <SectionHead title="Scenarios" />
      <div className="ai-scen">
        <div className="card sc up"><span><Icon name="up" size={16} sw={3} /> If it goes up</span><p>{r.scenarios.bull}</p></div>
        <div className="card sc down"><span><Icon name="down" size={16} sw={3} /> If it drops</span><p>{r.scenarios.bear}</p></div>
      </div>

      <SectionHead title="Signals" sub="What the indicators say" />
      <div className="list card-list">
        {r.factors.map(f => <div key={f.label} className="ai-factor"><i className={f.tone} /><span><b>{f.label}</b></span><em className={f.tone}>{f.detail}</em></div>)}
      </div>

      <UpgradeCard plan="plus" title="Go deeper with Pro Plus" text="Longer breakdowns and automatic high-strength signal alerts." />
      <div className="split-btns ai-after">
        <Button kind="soft" icon="candle" full onClick={() => nav.push('trade', { sym: r.sym, side: r.action === 'sell' ? 'sell' : 'buy', slPips: Math.round(Math.abs(L.entry - L.stopLoss) / i.pip), tpPips: Math.round(Math.abs(L.takeProfit - L.entry) / i.pip) })}>Plan trade</Button>
        <Button kind="soft" icon="bell" full onClick={() => nav.sheet('alert', { sym: r.sym })}>Set alert</Button>
      </div>
      <SectionHead title="Watch out for" />
      <ul className="ai-risks">{r.risks.map(x => <li key={x}><Icon name="shield" size={15} /> {x}</li>)}</ul>
    </div>
  );
}

export function AnalysePicker({ close }: { params: any; close: () => void }) {
  const { quotes } = useMarket();
  const st = useAiState();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const term = q.trim().toLowerCase();
  const list = INSTRUMENTS.filter(i => (cat === 'all' || i.cat === cat) && (!term || i.sym.toLowerCase().includes(term) || i.name.toLowerCase().includes(term)));
  return (
    <div className="sheet-body full">
      <SheetHead title="Choose a market" sub="What should the AI look at?" onClose={close} />
      <div className="search-box"><Icon name="search" size={19} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search markets" aria-label="Search markets" /></div>
      <Chips value={cat} onChange={setCat} options={['all', 'forex', 'crypto', 'metals', 'stocks'].map(x => ({ id: x, label: x === 'all' ? 'All' : x[0].toUpperCase() + x.slice(1) }))} />
      <div className="list card-list">
        {list.map(i => (
          <button key={i.sym} className={`asset-row simple ${i.sym === st.sym ? 'sel' : ''}`} onClick={() => { aiState.set({ sym: i.sym }); close(); }}>
            <AssetIcon sym={i.sym} size={40} />
            <span className="ar-name"><b>{i.name}</b><small>{i.sym}</small></span>
            <span className="ar-price"><b><LivePrice sym={i.sym} /></b><Delta v={quotes[i.sym].change} plain /></span>
            {i.sym === st.sym && <Icon name="check" size={18} sw={3} />}
          </button>
        ))}
      </div>
      {!list.length && <Empty icon="search" title="No match" text="Try another search." />}
    </div>
  );
}

export function AiInfoSheet({ close }: { params: any; close: () => void }) {
  return (
    <div className="sheet-body">
      <SheetHead title="About AI Analyse" onClose={close} />
      <div className="prose-sheet">
        <div className="ai-info-orb"><AiOrb size={96} /></div>
        <p>Pick a market and timeframe, then tap <b>Analyse now</b>. You get a clear Buy, Sell or Wait call with signal strength, levels, a validity timer and the reasons behind it.</p>
        <p>Results are an aid for learning and planning. They can be wrong, and nothing here is investment advice.</p>
      </div>
      <Button full onClick={close}>Got it</Button>
    </div>
  );
}

/* ───────── Daily limit popup ───────── */
function useCountdown(to: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(i); }, []);
  const left = Math.max(0, to - now);
  const p = (n: number) => String(n).padStart(2, '0');
  return { h: p(Math.floor(left / 3600000)), m: p(Math.floor(left / 60000) % 60), s: p(Math.floor(left / 1000) % 60), over: left <= 0 };
}

export function AiLimitDialog({ params, close }: { params: Partial<DailyLimit>; close: () => void }) {
  const limit = Math.max(1, params.limit ?? 3);
  const used = Math.min(limit, params.used ?? limit);
  const t = useCountdown(params.resetAt ?? nextUtcMidnight());
  const subscribe = () => { nav.closeAllSheets(); window.setTimeout(() => nav.push('plans', { focus: 'plus' }), 320); };
  return (
    <div className="dialog-body center ai-limit">
      <span className="al-hero" aria-hidden="true">
        <AiOrb size={104} />
        <span className="al-lock"><Icon name="lock" size={20} sw={2.6} /></span>
      </span>
      <h2>Daily limit reached</h2>
      <p>You have used all {limit} of today's AI analyses. Subscribe to keep analysing now, or come back tomorrow.</p>
      <div className="al-meter" role="img" aria-label={`${used} of ${limit} analyses used today`}>
        {Array.from({ length: limit }, (_, k) => <i key={k} className={k < used ? 'on' : ''} />)}
        <small>{used} / {limit} used today</small>
      </div>
      <div className="al-reset">
        <small>{t.over ? 'Your analyses have reset' : 'Resets in'}</small>
        {!t.over && <div className="al-clock"><b>{t.h}</b><i>:</i><b>{t.m}</b><i>:</i><b>{t.s}</b></div>}
      </div>
      <div className="al-perks">
        <span><Icon name="check" size={14} sw={3} /> More analyses every day</span>
        <span><Icon name="check" size={14} sw={3} /> Deeper analysis</span>
        <span><Icon name="check" size={14} sw={3} /> Automatic strong-signal alerts</span>
      </div>
      <Button full size="lg" icon="star" onClick={subscribe}>Subscribe to Pro</Button>
      <button className="al-later" onClick={close}>{t.over ? 'Analyse now' : 'Come back tomorrow'}</button>
    </div>
  );
}
