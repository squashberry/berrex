import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { Icon, type IconName } from '../lib/icons';
import { BY_SYM, CURRENCY_SYMBOL } from '../engine/instruments';
import { fmtPrice, useQuote } from '../engine/market';
import { Sparkline } from './charts';
import { nav } from '../store/nav';
import { buzz, pct } from '../lib/fmt';

const CCY_COLOR: Record<string, string> = { USD: '#1F4FD8', EUR: '#2B59FF', GBP: '#CF2E4B', JPY: '#E94B4B', AUD: '#0A8F6A', CAD: '#D6322E', CHF: '#E02020', NZD: '#222B45', XAU: '#FFD23F', XAG: '#C9D1D9' };

export function AssetIcon({ sym, size = 44 }: { sym: string; size?: number }) {
  const i = BY_SYM[sym];
  if (!i) return null;
  if (i.cat === 'forex') {
    const s = size * 0.72;
    const circle = (ccy: string, style: CSSProperties) => (
      <span className="fx-dot" style={{ width: s, height: s, background: CCY_COLOR[ccy] ?? '#333', fontSize: s * 0.36, ...style }}>{CURRENCY_SYMBOL[ccy] ?? ccy[0]}</span>
    );
    return <span className="asset-icon fx" style={{ width: size, height: size }}>{circle(i.base, { left: 0, top: 0 })}{circle(i.quote, { right: 0, bottom: 0, boxShadow: '0 0 0 2.5px var(--card)' })}</span>;
  }
  return <span className="asset-icon" style={{ width: size, height: size, background: i.color, color: i.ink, fontSize: size * (i.glyph.length > 1 ? 0.34 : 0.46) }}>{i.glyph}</span>;
}

export function Delta({ v, big = false, plain = false }: { v: number; big?: boolean; plain?: boolean }) {
  const up = v >= 0;
  return <span className={`delta ${up ? 'up' : 'down'} ${big ? 'big' : ''} ${plain ? 'plain' : ''}`}>{!plain && <Icon name={up ? 'up' : 'down'} size={big ? 13 : 11} sw={3} />}{pct(v)}</span>;
}

export function LivePrice({ sym, size, dollar = false }: { sym: string; size?: number; dollar?: boolean }) {
  const q = useQuote(sym);
  return <span key={q.ts} className={`live-price ${q.dir > 0 ? 'f-up' : q.dir < 0 ? 'f-down' : ''}`} style={size ? { fontSize: size } : undefined}>{dollar ? '$' : ''}{fmtPrice(sym, q.price)}</span>;
}

export function AssetRow({ sym, onClick, right, sub }: { sym: string; onClick?: () => void; right?: ReactNode; sub?: ReactNode }) {
  const i = BY_SYM[sym];
  const q = useQuote(sym);
  const up = q.change >= 0;
  return (
    <button className="asset-row" onClick={onClick ?? (() => nav.push('asset', { sym }))}>
      <AssetIcon sym={sym} />
      <span className="ar-name"><b>{i.name}</b><small>{sub ?? sym}</small></span>
      <Sparkline data={q.spark} up={up} />
      <span className="ar-price"><b><LivePrice sym={sym} /></b><Delta v={q.change} plain /></span>
      {right}
    </button>
  );
}

export function Button({ children, onClick, kind = 'primary', icon, full, disabled, size, type }: { children: ReactNode; onClick?: () => void; kind?: 'primary' | 'dark' | 'ghost' | 'buy' | 'sell' | 'soft'; icon?: IconName; full?: boolean; disabled?: boolean; size?: 'sm' | 'lg'; type?: 'button' | 'submit' }) {
  return (
    <button type={type ?? 'button'} className={`btn ${kind} ${full ? 'full' : ''} ${size ?? ''}`} disabled={disabled} onClick={() => { buzz(8); onClick?.(); }}>
      {icon && <Icon name={icon} size={18} sw={2.2} />}<span>{children}</span>
    </button>
  );
}

export function RoundAction({ icon, label, onClick, dark }: { icon: IconName; label: string; onClick: () => void; dark?: boolean }) {
  return (
    <button className="round-action" onClick={() => { buzz(8); onClick(); }}>
      <span className={dark ? 'ra-circle dark' : 'ra-circle'}><Icon name={icon} size={22} sw={2.3} /></span>
      <small>{label}</small>
    </button>
  );
}

export function Segmented<T extends string>({ options, value, onChange, compact }: { options: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; compact?: boolean }) {
  const idx = Math.max(0, options.findIndex(o => o.id === value));
  return (
    <div className={`segmented ${compact ? 'compact' : ''}`} style={{ '--n': options.length, '--i': idx } as CSSProperties} role="tablist">
      <span className="seg-thumb" />
      {options.map(o => <button key={o.id} role="tab" aria-selected={o.id === value} className={o.id === value ? 'on' : ''} onClick={() => { buzz(5); onChange(o.id); }}>{o.label}</button>)}
    </div>
  );
}

export function Chips<T extends string>({ options, value, onChange }: { options: { id: T; label: ReactNode; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="chips" role="tablist">
      {options.map(o => <button key={o.id} role="tab" className={o.id === value ? 'chip on' : 'chip'} onClick={() => { buzz(5); onChange(o.id); }}>{o.label}{o.count !== undefined && <i>{o.count}</i>}</button>)}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button role="switch" aria-checked={on} aria-label={label} className={on ? 'toggle on' : 'toggle'} onClick={() => { buzz(8); onChange(!on); }}><span /></button>;
}

export function Stepper({ value, onChange, step, min, max, digits = 2 }: { value: number; onChange: (v: number) => void; step: number; min: number; max?: number; digits?: number }) {
  const set = (v: number) => onChange(Math.min(max ?? Infinity, Math.max(min, Number(v.toFixed(digits)))));
  return (
    <div className="stepper">
      <button aria-label="Decrease" onClick={() => { buzz(6); set(value - step); }}><Icon name="minus" size={18} sw={2.6} /></button>
      <input inputMode="decimal" value={Number.isFinite(value) ? String(value) : ''} onChange={e => { const n = Number(e.target.value); if (Number.isFinite(n)) onChange(n); }} onBlur={() => set(value)} />
      <button aria-label="Increase" onClick={() => { buzz(6); set(value + step); }}><Icon name="plus" size={18} sw={2.6} /></button>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function PageHeader({ title, sub, right, back = true, dark }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; back?: boolean; dark?: boolean }) {
  return (
    <header className={`page-header ${dark ? 'on-y' : ''}`}>
      {back ? <button className="circle-btn y" onClick={() => nav.pop()} aria-label="Back"><Icon name="chevL" size={20} sw={2.6} /></button> : <span className="ph-spacer" />}
      <div className="ph-title"><h1>{title}</h1>{sub && <small>{sub}</small>}</div>
      <div className="ph-right">{right ?? <span className="ph-spacer" />}</div>
    </header>
  );
}

export function SectionHead({ title, action, onAction, sub }: { title: ReactNode; action?: string; onAction?: () => void; sub?: ReactNode }) {
  return (
    <div className="section-head">
      <div><h2>{title}</h2>{sub && <small>{sub}</small>}</div>
      {action && <button className="pill-btn" onClick={onAction}>{action} <Icon name="chevR" size={14} sw={2.6} /></button>}
    </div>
  );
}

export function Empty({ icon, title, text, action, onAction }: { icon: IconName; title: string; text: string; action?: string; onAction?: () => void }) {
  return (
    <div className="empty">
      <span className="empty-icon"><Icon name={icon} size={28} /></span>
      <b>{title}</b><p>{text}</p>
      {action && <Button onClick={onAction} size="sm">{action}</Button>}
    </div>
  );
}

export function useCountUp(target: number, ms = 700) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const a = from.current, b = target;
    if (a === b) return;
    const t0 = performance.now();
    let raf = 0;
    const loop = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      setV(a + (b - a) * e);
      if (k < 1) raf = requestAnimationFrame(loop); else from.current = b;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: 'up' | 'down' }) {
  return <div className="stat"><small>{label}</small><b className={tone}>{value}</b></div>;
}

export function Confetti({ burst }: { burst: number }) {
  const pieces = Array.from({ length: 42 }, (_, i) => i);
  return (
    <div className="confetti" key={burst} aria-hidden="true">
      {pieces.map(i => {
        const a = (i / pieces.length) * Math.PI * 2 + (i % 3) * 0.3, d = 90 + ((i * 37) % 120);
        return <i key={i} style={{ '--dx': `${Math.cos(a) * d}px`, '--dy': `${Math.sin(a) * d - 60}px`, '--r': `${(i * 53) % 360}deg`, background: ['#FFDD2A', '#111', '#22B04B', '#fff', '#FF6B6B'][i % 5], animationDelay: `${(i % 6) * 18}ms` } as CSSProperties} />;
      })}
    </div>
  );
}
