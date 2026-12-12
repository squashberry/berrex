import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Candle } from '../engine/market';
import { LogoMark } from './Logo';

export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth || 320);
    const ro = new ResizeObserver(() => setW(el.clientWidth || 320));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function smooth(pts: [number, number][]) {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx.toFixed(1)} ${y0.toFixed(1)} ${cx.toFixed(1)} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return d;
}

export function Sparkline({ data, up, w = 60, h = 30, fill = true, stroke = 1.8, stretch = false }: { data: number[]; up: boolean; w?: number; h?: number; fill?: boolean; stroke?: number; stretch?: boolean }) {
  const id = useId().replace(/:/g, '');
  const { d, area, single } = useMemo(() => {
    const values = data.filter(v => Number.isFinite(v) && v > 0);
    if (values.length < 2) {
      return { d: '', area: '', single: values.length === 1 ? [w / 2, h / 2] as [number, number] : null };
    }
    const min = Math.min(...values), max = Math.max(...values), r = max - min || 1;
    const pts = values.map((v, i): [number, number] => [(i / (values.length - 1)) * w, 3 + (1 - (v - min) / r) * (h - 6)]);
    const line = smooth(pts);
    const fillPath = line ? line + ' L' + w + ' ' + h + ' L0 ' + h + ' Z' : '';
    return { d: line, area: fillPath, single: null };
  }, [data, w, h]);
  const c = up ? 'var(--up)' : 'var(--down)';
  return (
    <svg className={stretch ? 'spark stretch' : 'spark'} width={stretch ? undefined : w} height={stretch ? undefined : h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio={stretch ? 'none' : undefined} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c} stopOpacity=".28" />
          <stop offset="1" stopColor={c} stopOpacity="0" />
        </linearGradient>
      </defs>
      {fill && area && <path d={area} fill={`url(#${id})`} />}
      {d && <path d={d} fill="none" stroke={c} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" vectorEffect={stretch ? 'non-scaling-stroke' : undefined} />}
      {single && <circle cx={single[0]} cy={single[1]} r={Math.max(1.5, stroke)} fill={c} />}
    </svg>
  );
}

type S = { t: number; v: number };
export function AreaChart({ series, up = true, height = 230, onScrub, fmt, tone }: { series: S[]; up?: boolean; height?: number; onScrub?: (s: S | null) => void; fmt: (n: number) => string; tone?: 'gold' }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const id = useId().replace(/:/g, '');
  const pad = { t: 28, b: 14, x: 6 };
  const vals = series.map(s => s.v);
  const min = Math.min(...vals), max = Math.max(...vals), r = max - min || 1;
  const x = (i: number) => pad.x + (i / Math.max(1, series.length - 1)) * (w - pad.x * 2);
  const y = (v: number) => pad.t + (1 - (v - min) / r) * (height - pad.t - pad.b);
  const pts = series.map((s, i): [number, number] => [x(i), y(s.v)]);
  const line = smooth(pts);
  const area = line ? line + ' L' + x(series.length - 1) + ' ' + height + ' L' + x(0) + ' ' + height + ' Z' : '';
  const idx = hover ?? series.length - 1;
  const [px, py] = pts[idx] ?? [0, 0];
  const color = tone === 'gold' ? '#E5B800' : up ? 'var(--up)' : 'var(--down)';
  const bubbleW = Math.max(74, fmt(series[idx]?.v ?? 0).length * 8 + 26);
  const bx = Math.min(Math.max(px + 14, 4), w - bubbleW - 4);

  const move = (clientX: number) => {
    const el = ref.current; if (!el) return;
    const rect = el.getBoundingClientRect();
    const i = Math.round(((clientX - rect.left - pad.x) / (rect.width - pad.x * 2)) * (series.length - 1));
    const ci = Math.min(series.length - 1, Math.max(0, i));
    setHover(ci); onScrub?.(series[ci]);
  };
  const end = () => { setHover(null); onScrub?.(null); };

  return (
    <div ref={ref} className="area-chart" style={{ height }}
      onPointerDown={e => { (e.target as Element).setPointerCapture?.(e.pointerId); move(e.clientX); }}
      onPointerMove={e => { if (e.buttons || e.pointerType === 'mouse') move(e.clientX); }}
      onPointerUp={end} onPointerLeave={end} onPointerCancel={end}>
      <svg width={w} height={height} role="img" aria-label="Price chart">
        <defs>
          <linearGradient id={`f${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity=".22" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
          <pattern id={`p${id}`} width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1" fill={color} /></pattern>
          <radialGradient id={`r${id}`} cx={px / w} cy={py / height} r=".5" gradientUnits="objectBoundingBox">
            <stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id={`m${id}`}><rect width={w} height={height} fill={`url(#r${id})`} /></mask>
        </defs>
        <rect width={w} height={height} fill={`url(#p${id})`} mask={`url(#m${id})`} opacity=".5" />
        {area && <path d={area} fill={`url(#f${id})`} />}
        {line && <path className="area-line" d={line} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" />}
        {!line && <circle cx={px} cy={py} r="4" fill={color} />}
        <line x1={px} x2={px} y1={pad.t - 10} y2={height - pad.b} stroke={color} strokeDasharray="3 4" opacity=".7" />
        <circle cx={px} cy={py} r="11" fill={color} opacity=".18" className="pulse-ring" />
        <circle cx={px} cy={py} r="6.5" fill="#fff" stroke={color} strokeWidth="3.4" />
        <g transform={`translate(${bx} ${Math.max(4, py - 46)})`}>
          <rect width={bubbleW} height="30" rx="15" fill="var(--card)" stroke={color} strokeWidth="1.6" />
          <text x={bubbleW / 2} y="19.500" textAnchor="middle" fontSize="12.500" fontWeight="800" fill="var(--ink)">{fmt(series[idx]?.v ?? 0)}</text>
        </g>
      </svg>
    </div>
  );
}

export function CandleChart({ candles, digits, height = 280, live = true }: { candles: Candle[]; digits: number; height?: number; live?: boolean }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const axisW = 54, padT = 10, volH = 34, padB = 22;
  const count = Math.max(20, Math.min(candles.length, Math.floor((w - axisW) / 7.5)));
  const vis = candles.slice(-count);
  const hi = Math.max(...vis.map(c => c.h)), lo = Math.min(...vis.map(c => c.l)), r = hi - lo || 1;
  const plotH = height - padT - volH - padB;
  const step = (w - axisW) / vis.length;
  const bw = Math.max(3, Math.min(11, step * 0.62));
  const y = (v: number) => padT + (1 - (v - lo) / r) * plotH;
  const vmax = Math.max(...vis.map(c => c.v), 0) || 1;
  const last = vis[vis.length - 1];
  const cur = hover !== null ? vis[hover] : last;
  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(k => lo + r * k);
  const labelEvery = Math.max(1, Math.round(vis.length / 5));

  const move = (clientX: number) => {
    const el = ref.current; if (!el) return;
    const rect = el.getBoundingClientRect();
    setHover(Math.min(vis.length - 1, Math.max(0, Math.floor((clientX - rect.left) / step))));
  };

  return (
    <div ref={ref} className="candle-chart" style={{ height }}
      onPointerDown={e => move(e.clientX)} onPointerMove={e => { if (e.buttons || e.pointerType === 'mouse') move(e.clientX); }}
      onPointerLeave={() => setHover(null)} onPointerUp={() => setHover(null)}>
      <svg width={w} height={height} role="img" aria-label="Candlestick chart">
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1="0" x2={w - axisW} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray="2 5" />
            <text x={w - axisW + 6} y={y(t) + 3.500} fontSize="10" fill="var(--muted)" fontWeight="600">{fmt(t)}</text>
          </g>
        ))}
        {vis.map((c, i) => {
          const cx = i * step + step / 2, up = c.c >= c.o;
          const col = up ? 'var(--up)' : 'var(--down)';
          const top = y(Math.max(c.o, c.c)), bot = y(Math.min(c.o, c.c));
          const vh = (c.v / vmax) * (volH - 4);
          const isLast = i === vis.length - 1 && live;
          return (
            <g key={c.t} opacity={hover !== null && hover !== i ? 0.55 : 1} className={isLast ? 'candle-live' : undefined}>
              <line x1={cx} x2={cx} y1={y(c.h)} y2={y(c.l)} stroke={col} strokeWidth="1.400" />
              <rect x={cx - bw / 2} y={top} width={bw} height={Math.max(1.500, bot - top)} rx="1.800" fill={col} />
              <rect x={cx - bw / 2} y={height - padB - vh} width={bw} height={vh} rx="1.500" fill={col} opacity=".28" />
            </g>
          );
        })}
        {vis.map((c, i) => i % labelEvery === 0 && (
          <text key={'l' + c.t} x={i * step + step / 2} y={height - 6} fontSize="9.500" fill="var(--muted)" textAnchor="middle" fontWeight="600">
            {new Date(c.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </text>
        ))}
        <line x1="0" x2={w - axisW} y1={y(last.c)} y2={y(last.c)} stroke={last.c >= last.o ? 'var(--up)' : 'var(--down)'} strokeDasharray="4 3" opacity=".8" />
        <g transform={`translate(${w - axisW} ${y(last.c) - 9})`}>
          <rect width={axisW} height="18" rx="6" fill={last.c >= last.o ? 'var(--up)' : 'var(--down)'} />
          <text x={axisW / 2} y="12.500" textAnchor="middle" fontSize="10" fontWeight="800" fill="#fff">{fmt(last.c)}</text>
        </g>
        {hover !== null && <line x1={hover * step + step / 2} x2={hover * step + step / 2} y1={padT} y2={height - padB} stroke="var(--ink)" opacity=".35" strokeDasharray="3 3" />}
      </svg>
      <div className="candle-legend">
        <span>O <b>{fmt(cur.o)}</b></span><span>H <b>{fmt(cur.h)}</b></span><span>L <b>{fmt(cur.l)}</b></span><span>C <b>{fmt(cur.c)}</b></span>
      </div>
    </div>
  );
}

export function Donut({ parts, size = 132, thickness = 16, children }: { parts: { v: number; color: string }[]; size?: number; thickness?: number; children?: React.ReactNode }) {
  const total = parts.reduce((a, p) => a + p.v, 0) || 1;
  const rad = (size - thickness) / 2, C = 2 * Math.PI * rad;
  let acc = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={rad} fill="none" stroke="var(--line)" strokeWidth={thickness} />
        {parts.map((p, i) => {
          const len = (p.v / total) * C;
          const el = <circle key={i} className="donut-seg" cx={size / 2} cy={size / 2} r={rad} fill="none" stroke={p.color} strokeWidth={thickness} strokeLinecap="round"
            strokeDasharray={`${Math.max(0, len - 5)} ${C}`} strokeDashoffset={-acc} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ animationDelay: `${i * 90}ms` }} />;
          acc += len;
          return el;
        })}
      </svg>
      <div className="donut-center">{children}</div>
    </div>
  );
}

/** Semi-circular technical gauge, value in [-1, 1] */
export function Gauge({ value, label }: { value: number; label: string }) {
  const a = (-90 + ((value + 1) / 2) * 180) * (Math.PI / 180);
  const cx = 100, cy = 100, r = 78;
  const nx = cx + Math.sin(a) * 60, ny = cy - Math.cos(a) * 60;
  const arc = (from: number, to: number, c: string) => {
    const p = (t: number) => { const ang = (-180 + t * 180) * Math.PI / 180; return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]; };
    const [x1, y1] = p(from), [x2, y2] = p(to);
    return <path d={`M${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2}`} stroke={c} strokeWidth="14" fill="none" strokeLinecap="round" />;
  };
  return (
    <div className="gauge">
      <svg viewBox="0 0 200 116" width="100%">
        {arc(0.0, 0.2, 'var(--down)')}{arc(0.22, 0.4, '#FF9F43')}{arc(0.42, 0.58, '#C9CED6')}{arc(0.6, 0.78, '#8BD16B')}{arc(0.8, 1, 'var(--up)')}
        <line className="needle" x1={cx} y1={cy} x2={nx} y2={ny} stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
        <circle cx={cx} cy={cy} r="8" fill="var(--ink)" /><circle cx={cx} cy={cy} r="3" fill="var(--y)" />
      </svg>
      <div className="gauge-label">{label}</div>
    </div>
  );
}

export function Bars({ data, height = 70 }: { data: { v: number; label: string }[]; height?: number }) {
  const max = Math.max(...data.map(d => Math.abs(d.v)), 1);
  return (
    <div className="bars" style={{ height }}>
      {data.map((d, i) => (
        <div key={i} className="bar-col" title={d.label}>
          <div className={d.v >= 0 ? 'bar up' : 'bar down'} style={{ height: `${Math.max(6, (Math.abs(d.v) / max) * 100)}%`, animationDelay: `${i * 40}ms` }} />
        </div>
      ))}
    </div>
  );
}

/** Shown in place of a chart while its history loads: the looping BerreX mark on a soft pulse. */
export function ChartLoader({ label = 'Loading chart', sub, height = 230 }: { label?: string; sub?: string; height?: number }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setSlow(true), 12000); return () => window.clearTimeout(t); }, []);
  return (
    <div className="chart-loader" style={{ minHeight: height }} role="status" aria-live="polite">
      <span className="cl-grid" aria-hidden="true" />
      <span className="cl-logo" aria-hidden="true"><i /><i /><LogoMark size={76} /></span>
      <b>{label}<em className="cl-dots"><s>.</s><s>.</s><s>.</s></em></b>
      <small>{slow ? 'Taking longer than usual. Still trying.' : sub ?? 'Fetching live prices'}</small>
    </div>
  );
}
