import { useEffect, useRef, useState } from 'react';
import { AssetIcon, Button, Chips, Delta, Empty, LivePrice, PageHeader, SectionHead } from '../ui/kit';
import { Icon } from '../lib/icons';
import { INSTRUMENTS, BY_SYM } from '../engine/instruments';
import { fmtPrice, useMarket } from '../engine/market';
import { AI_TFS, aiState, buildRequest, cachedAnalysis, rememberAnalysis, requestAnalysis, useAiState, type AiTF, type AnalysisResult } from '../engine/ai';
import { nav, useNav } from '../store/nav';
import { SheetHead } from '../sheets/Sheets';
import { toast } from '../store/toast';
import { ago } from '../lib/fmt';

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

export function Analyse({ params }: { params: { sym?: string } }) {
  const st = useAiState();
  const { quotes } = useMarket();
  const { mode } = useNav();
  const [phase, setPhase] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [step, setStep] = useState(0);
  const [res, setRes] = useState<AnalysisResult | null>(null);
  const ctl = useRef<AbortController | null>(null);

  useEffect(() => { if (params?.sym && BY_SYM[params.sym]) aiState.set({ sym: params.sym }); }, [params?.sym]);
  // show last result for this market/timeframe if we have one
  useEffect(() => {
    const c = cachedAnalysis(st.sym, st.tf);
    setRes(c ?? null); setPhase(c ? 'done' : 'idle');
    return () => ctl.current?.abort();
  }, [st.sym, st.tf]);
  useEffect(() => {
    if (phase !== 'running') return;
    setStep(0);
    const t = window.setInterval(() => setStep(s => Math.min(s + 1, STEPS.length - 1)), 620);
    return () => window.clearInterval(t);
  }, [phase]);

  const run = async () => {
    ctl.current?.abort(); const c = new AbortController(); ctl.current = c;
    setPhase('running');
    try {
      const r = await requestAnalysis(buildRequest(st.sym, st.tf, c.signal));
      if (c.signal.aborted) return;
      rememberAnalysis(r); setRes(r); setPhase('done');
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      setPhase('error'); toast.push({ title: 'Analysis failed', body: 'Try again in a moment.', tone: 'bad', icon: 'info' });
    }
  };
  const cancel = () => { ctl.current?.abort(); setPhase(res ? 'done' : 'idle'); };

  const i = BY_SYM[st.sym], q = quotes[st.sym];
  return (
    <div className="page-scroll with-bar ai-page">
      <PageHeader title="AI Analyse" sub="Tap a market, get a read" right={<button className="circle-btn" onClick={() => nav.sheet('aiinfo')} aria-label="About AI Analyse"><Icon name="info" size={19} /></button>} />

      <button className="ai-pair card" onClick={() => nav.sheet('apicker')} disabled={phase === 'running'}>
        <AssetIcon sym={st.sym} size={46} />
        <span className="ar-name"><small>Market</small><b>{i.name}</b></span>
        <span className="ar-price"><b><LivePrice sym={st.sym} /></b><Delta v={q.change} plain /></span>
        <Icon name="chevD" size={18} sw={2.6} />
      </button>
      <Chips value={st.tf} onChange={(tf: AiTF) => aiState.set({ tf })} options={AI_TFS.map(t => ({ id: t.id, label: t.label }))} />

      {phase === 'idle' && (
        <section className="ai-hero">
          <AiOrb size={150} />
          <h2>Ready when you are</h2>
          <p>Analyse {st.sym} on the {AI_TFS.find(t => t.id === st.tf)!.label} chart. You get bias, key levels, scenarios and the reasons behind them.</p>
          <div className="ai-bullets"><span><Icon name="target" size={15} /> Entry, stop &amp; target</span><span><Icon name="layers" size={15} /> Support &amp; resistance</span><span><Icon name="bolt" size={15} /> Bull / bear cases</span></div>
        </section>
      )}

      {phase === 'running' && (
        <section className="ai-hero running" aria-live="polite">
          <AiOrb size={150} busy />
          <h2>Analysing {st.sym}…</h2>
          <ul className="ai-steps">{STEPS.map((s, k) => <li key={s} className={k < step ? 'done' : k === step ? 'now' : ''}><i>{k < step ? <Icon name="check" size={12} sw={3.4} /> : null}</i>{s}</li>)}</ul>
          <button className="link-btn" onClick={cancel}>Cancel</button>
        </section>
      )}

      {phase === 'error' && <Empty icon="info" title="Couldn't finish" text="Something went wrong while analysing. Try again." />}

      {phase === 'done' && res && <Result r={res} />}

      {phase === 'done' && res && (
        <div className="split-btns ai-after">
          <Button kind="soft" icon="rocket" full onClick={() => { nav.switchMode('demo'); window.setTimeout(() => nav.push('dasset', { sym: st.sym }), 1350); }}>{mode === 'demo' ? 'Trade in demo' : 'Practice in demo'}</Button>
          <Button kind="soft" icon="candle" full onClick={() => nav.push('trade', { sym: st.sym })}>Plan trade</Button>
        </div>
      )}

      <p className="fine">AI output can be wrong. Educational only, not investment advice.</p>
      <div className="action-bar single">
        <button className="act ai" onClick={run} disabled={phase === 'running'}>
          <Icon name={phase === 'done' ? 'refresh' : 'sparkle'} size={20} sw={2.4} />
          <span>{phase === 'running' ? 'Analysing…' : phase === 'done' ? 'Re-analyse' : 'Analyse now'}</span>
        </button>
      </div>
    </div>
  );
}

function Result({ r }: { r: AnalysisResult }) {
  const i = BY_SYM[r.sym];
  const tone = r.bias === 'bullish' ? 'up' : r.bias === 'bearish' ? 'down' : 'flat';
  const L = r.levels;
  return (
    <div className="ai-result">
      <section className={`card ai-verdict ${tone}`}>
        <div className="av-top">
          <span className={`av-bias ${tone}`}><Icon name={tone === 'up' ? 'up' : tone === 'down' ? 'down' : 'swap'} size={16} sw={3} /> {r.bias}</span>
          {r.source === 'placeholder' && <span className="ai-preview">Preview</span>}
          <small>{ago(r.at)}</small>
        </div>
        <h2>{r.headline}</h2>
        <div className="av-conf" style={{ ['--p' as any]: `${r.confidence}%` }}>
          <span className="conf-ring"><b>{r.confidence}</b><small>%</small></span>
          <div><b>Confidence</b><small>How strongly the signals agree</small></div>
        </div>
        <p>{r.summary}</p>
      </section>

      <SectionHead title="Key levels" sub={`Suggested for ${r.tf} · ${r.sym}`} />
      <div className="ai-levels">
        <div className="lv entry"><small>Entry</small><b>{fmtPrice(r.sym, L.entry)}</b></div>
        <div className="lv sl"><small>Stop loss</small><b>{fmtPrice(r.sym, L.stopLoss)}</b></div>
        <div className="lv tp"><small>Take profit</small><b>{fmtPrice(r.sym, L.takeProfit)}</b></div>
      </div>
      <div className="card ai-sr">
        <div><small>Support</small><b className="down">{fmtPrice(r.sym, L.support)}</b></div>
        <span className="sr-bar"><i style={{ left: `${Math.min(96, Math.max(4, ((L.entry - L.support) / Math.max(1e-9, L.resistance - L.support)) * 100))}%` }} /></span>
        <div style={{ textAlign: 'right' }}><small>Resistance</small><b className="up">{fmtPrice(r.sym, L.resistance)}</b></div>
      </div>

      <SectionHead title="Scenarios" />
      <div className="ai-scen">
        <div className="card sc up"><span><Icon name="up" size={16} sw={3} /> Bull case</span><p>{r.scenarios.bull}</p></div>
        <div className="card sc down"><span><Icon name="down" size={16} sw={3} /> Bear case</span><p>{r.scenarios.bear}</p></div>
      </div>

      <SectionHead title="Why" sub="Signals behind the read" />
      <div className="list card-list">
        {r.factors.map(f => <div key={f.label} className="ai-factor"><i className={f.tone} /><span><b>{f.label}</b></span><em className={f.tone}>{f.detail}</em></div>)}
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
        <p>Pick a market and timeframe, then tap <b>Analyse now</b>. You get a bias, confidence, suggested levels, bull and bear scenarios and the signals behind them.</p>
        <p>Results are an aid for learning and planning. They can be wrong, and nothing here is investment advice.</p>
      </div>
      <Button full onClick={close}>Got it</Button>
    </div>
  );
}
