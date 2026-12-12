import { useEffect, useRef, useState } from 'react';
import { LogoMark, Wordmark } from '../ui/Logo';
import { Button, Delta, AssetIcon } from '../ui/kit';
import { Icon } from '../lib/icons';
import { Sparkline, Gauge } from '../ui/charts';
import { useQuote } from '../engine/market';
import { usd } from '../lib/fmt';

export function Splash({ onDone }: { onDone: () => void }) {
  useEffect(() => { const t = window.setTimeout(onDone, 2800); return () => window.clearTimeout(t); }, [onDone]);
  return (
    <div className="splash" onClick={onDone}>
      <div className="splash-bg"><i /><i /><i /></div>
      <div className="splash-center">
        <div className="splash-logo">
          <span className="orbit o-a"><i /></span><span className="orbit o-b"><i /></span><span className="orbit o-c"><i /></span>
          <LogoMark size={132} />
        </div>
        <Wordmark size={44} />
        <p className="splash-tag"><span>Forex &amp; Crypto Trading</span></p>
      </div>
      <div className="splash-load"><span /></div>
      <small className="splash-foot">Tap to continue</small>
    </div>
  );
}

function PreviewHome() {
  const q = useQuote('BTC/USD');
  return (
    <div className="pv pv-home">
      <div className="pv-card">
        <small>Total Portfolio Value</small>
        <b>{usd(24580.45)}</b>
        <div className="pv-cats">{['Stocks', 'Crypto', 'ETFs', 'Gold'].map((c, i) => <span key={c} style={{ animationDelay: `${i * 120}ms` }}><i><Icon name={(['candle', 'wallet', 'bank', 'layers'] as const)[i]} size={18} /></i>{c}</span>)}</div>
      </div>
      <div className="pv-row"><AssetIcon sym="BTC/USD" size={38} /><span><b>Bitcoin</b><small>BTC/USD</small></span><Sparkline data={q.spark} up={q.change >= 0} /><Delta v={q.change} plain /></div>
    </div>
  );
}
function PreviewDemo() {
  return (
    <div className="pv pv-demo">
      <div className="pv-yellow"><small>DEMO EQUITY</small><b>{usd(10000)}</b><span><i className="live-dot" /> Paper account</span></div>
      <div className="pv-actions"><button className="pv-buy"><Icon name="up" size={16} sw={3} /> Buy</button><button className="pv-sell"><Icon name="down" size={16} sw={3} /> Sell</button></div>
    </div>
  );
}
function PreviewAlerts() {
  return (
    <div className="pv pv-alerts">
      <div className="pv-toast"><span><Icon name="bell" size={16} sw={2.6} /></span><div><b>Price alert hit</b><small>BTC/USD crossed above 102,000</small></div></div>
      <div className="pv-gauge"><Gauge value={0.55} label="Buy" /></div>
    </div>
  );
}

const SLIDES = [
  { t: 'Invest Smart, Grow Financially', d: 'Track forex, crypto, metals and stocks in one glossy, lightning-fast market desk.', V: PreviewHome },
  { t: 'Practice in the Demo Arena', d: 'Trade with $10,000 of virtual funds. Market, limit and stop orders with real risk controls.', V: PreviewDemo },
  { t: 'Alerts, Insights & Learning', d: 'Price alerts, technical readouts, calculators and bite-size lessons keep you one step ahead.', V: PreviewAlerts },
];

export function Welcome({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const x0 = useRef<number | null>(null);
  const last = i === SLIDES.length - 1;
  const go = (n: number) => setI(Math.max(0, Math.min(SLIDES.length - 1, n)));
  return (
    <div className="welcome" onTouchStart={e => { x0.current = e.touches[0].clientX; }} onTouchEnd={e => { if (x0.current !== null) { const dx = e.changedTouches[0].clientX - x0.current; if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1)); x0.current = null; } }}>
      <div className="welcome-top"><Wordmark size={22} /><button className="link-btn" onClick={onDone}>Skip</button></div>
      <div className="welcome-track" style={{ transform: `translateX(${-i * 100}%)` }}>
        {SLIDES.map((s, k) => (
          <section key={k} className={k === i ? 'welcome-slide on' : 'welcome-slide'} aria-hidden={k !== i}>
            <div className="welcome-art"><s.V /></div>
            <h1>{s.t}</h1><p>{s.d}</p>
          </section>
        ))}
      </div>
      <div className="welcome-foot">
        <div className="dots">{SLIDES.map((_, k) => <button key={k} className={k === i ? 'on' : ''} aria-label={`Slide ${k + 1}`} onClick={() => go(k)} />)}</div>
        <Button full size="lg" icon={last ? 'rocket' : undefined} onClick={() => (last ? onDone() : go(i + 1))}>{last ? 'Get started' : 'Next'}</Button>
      </div>
    </div>
  );
}
