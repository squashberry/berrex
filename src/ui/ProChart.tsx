import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Candle } from '../engine/market';
import { atrS, bollinger, emaS, heikinAshi, levels, macdS, rsiS, smaS, stochS, vwapS, type Num } from '../engine/indicators';
import { OVERLAYS, PANES, type ChartPrefs, type IndId } from '../store/chartPrefs';
import { Icon } from '../lib/icons';
import { buzz, compact } from '../lib/fmt';

export type ChartLine = { price: number; label: string; tone: 'alert' | 'entry' | 'sl' | 'tp' | 'user' | 'bid' | 'ask' | 'range' };
const TONE: Record<ChartLine['tone'], string> = { alert: '#F5B800', entry: '#3B82F6', sl: 'var(--down)', tp: 'var(--up)', user: '#8B5CF6', bid: 'var(--down)', ask: 'var(--up)', range: 'var(--muted)' };
const COLOR = Object.fromEntries([...OVERLAYS, ...PANES].map(x => [x.id, x.color])) as Record<IndId, string>;

function useSize<T extends HTMLElement>(): [React.RefObject<T | null>, number, number] {
  const ref = useRef<T | null>(null);
  const [s, setS] = useState({ w: 320, h: 420 });
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const read = () => setS({ w: el.clientWidth || 320, h: el.clientHeight || 420 });
    read();
    const ro = new ResizeObserver(read); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, s.w, s.h];
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const AXIS = 58, PAD_R = 34, TIME_H = 20;

export function ProChart({ candles, digits, tf, prefs, lines, drawMode, onDraw, live = true }: {
  candles: Candle[]; digits: number; tf: string; prefs: ChartPrefs; lines: ChartLine[]; drawMode: boolean; onDraw: (price: number) => void; live?: boolean;
}) {
  const [ref, w, h] = useSize<HTMLDivElement>();
  const uid = useId().replace(/:/g, '');
  const [count, setCount] = useState(70);
  const [off, setOff] = useState(0);
  const [hoverAbs, setHoverAbs] = useState<number | null>(null);
  const len = candles.length;

  /* ───── indicators over the full history ───── */
  const closes = useMemo(() => candles.map(c => c.c), [candles]);
  const lastKey = `${len}|${candles[len - 1]?.c}|${candles[len - 1]?.t}`;
  const ind = useMemo(() => {
    const on = (id: IndId) => prefs.inds.includes(id);
    return {
      sma20: on('sma20') ? smaS(closes, 20) : null, sma50: on('sma50') ? smaS(closes, 50) : null, sma200: on('sma200') ? smaS(closes, 200) : null,
      ema12: on('ema12') ? emaS(closes, 12) : null, ema26: on('ema26') ? emaS(closes, 26) : null,
      bb: on('bb') ? bollinger(closes) : null, vwap: on('vwap') ? vwapS(candles) : null,
      rsi: on('rsi') ? rsiS(closes) : null, macd: on('macd') ? macdS(closes) : null, stoch: on('stoch') ? stochS(candles) : null, atr: on('atr') ? atrS(candles) : null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastKey, prefs.inds.join(',')]);
  const hasVol = useMemo(() => candles.some(c => c.v > 0), [lastKey]);
  const shown = useMemo(() => (prefs.type === 'ha' ? heikinAshi(candles) : candles), [lastKey, prefs.type]);

  /* ───── window ───── */
  const nVis = clamp(count, Math.min(15, len), Math.max(len, 1));
  const maxOff = Math.max(0, len - Math.min(nVis, len));
  const offI = clamp(Math.round(off), 0, maxOff);
  const end = len - offI, start = Math.max(0, end - nVis);
  const vis = shown.slice(start, end);
  const rawVis = candles.slice(start, end);

  /* ───── layout ───── */
  const panes = PANES.filter(p => prefs.inds.includes(p.id) && (p.id !== 'vol' || hasVol)).map(p => p.id);
  const avail = h - TIME_H;
  const subH = panes.length ? clamp((avail - 190) / panes.length, 50, 80) : 0;
  const mainH = Math.max(120, avail - subH * panes.length);
  const plotW = Math.max(60, w - AXIS - PAD_R);
  const step = plotW / Math.max(1, vis.length);
  const x = (i: number) => i * step + step / 2;

  /* ───── price scale ───── */
  let hi = -Infinity, lo = Infinity;
  vis.forEach(c => { hi = Math.max(hi, c.h); lo = Math.min(lo, c.l); });
  if (ind.bb) for (let i = start; i < end; i++) { const u = ind.bb.up[i], l = ind.bb.lo[i]; if (u !== null) hi = Math.max(hi, u); if (l !== null) lo = Math.min(lo, l); }
  if (!isFinite(hi) || !isFinite(lo)) { hi = 1; lo = 0; }
  const padY = (hi - lo || hi * 0.002) * 0.08; hi += padY; lo -= padY;
  const padT = 34;
  const plotH = mainH - padT - 8;
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * plotH;
  const priceAt = (py: number) => lo + (1 - (py - padT) / plotH) * (hi - lo);
  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

  const last = candles[len - 1];
  const hov = hoverAbs !== null && hoverAbs >= start && hoverAbs < end ? hoverAbs : null;
  const cur = hov !== null ? candles[hov] : last;
  const prev = hov !== null ? candles[hov - 1] : candles[len - 2];
  const chg = cur && prev ? (cur.c / prev.c - 1) * 100 : 0;
  const upNow = cur ? cur.c >= cur.o : true;

  /* ───── gestures ───── */
  const g = useRef({ pts: new Map<number, { x: number; y: number }>(), sx: 0, sy: 0, sOff: 0, sCount: 70, pinch: 0, moved: false, cross: false, lp: 0 });
  const idxAt = (px: number) => start + clamp(Math.floor(px / step), 0, vis.length - 1);
  const local = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const p = local(e); const s = g.current; s.pts.set(e.pointerId, p);
    if (s.pts.size === 1) {
      s.sx = p.x; s.sy = p.y; s.sOff = off; s.moved = false; s.cross = false;
      window.clearTimeout(s.lp);
      s.lp = window.setTimeout(() => { if (!s.moved && !drawMode) { s.cross = true; buzz(10); setHoverAbs(idxAt(s.sx)); } }, 320);
    } else if (s.pts.size === 2) {
      window.clearTimeout(s.lp); s.moved = true; s.cross = false;
      const [a, b] = [...s.pts.values()]; s.pinch = Math.hypot(a.x - b.x, a.y - b.y) || 1; s.sCount = nVis;
    }
  };
  const move = (e: React.PointerEvent) => {
    const s = g.current; if (!s.pts.has(e.pointerId)) return;
    const p = local(e); s.pts.set(e.pointerId, p);
    if (s.pts.size === 2) {
      const [a, b] = [...s.pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      setCount(clamp(Math.round(s.sCount * (s.pinch / d)), 15, Math.max(15, Math.min(300, len))));
    } else if (s.pts.size === 1) {
      const dx = p.x - s.sx;
      if (!s.moved && Math.abs(dx) > 6) { s.moved = true; window.clearTimeout(s.lp); }
      if (s.cross) setHoverAbs(idxAt(p.x));
      else if (s.moved) setOff(clamp(s.sOff + dx / step, 0, maxOff));
    }
  };
  const up = (e: React.PointerEvent) => {
    const s = g.current; const p = s.pts.get(e.pointerId);
    window.clearTimeout(s.lp);
    const wasSingle = s.pts.size === 1;
    s.pts.delete(e.pointerId);
    if (wasSingle && p && !s.moved && !s.cross) {
      if (drawMode && p.y > padT && p.y < padT + plotH && p.x < plotW + step) onDraw(Number(priceAt(p.y).toFixed(digits)));
      else { const i = idxAt(p.x); setHoverAbs(prevH => (prevH === i ? null : i)); }
    }
  };
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const onWheel = (e: WheelEvent) => { e.preventDefault(); setCount(c => clamp(Math.round(c * (e.deltaY > 0 ? 1.12 : 0.89)), 15, Math.max(15, Math.min(300, len)))); };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [len, ref]);
  useEffect(() => { setHoverAbs(null); setOff(0); }, [candles[0]?.t, tf]);

  /* ───── time axis ───── */
  const labelIdx = useMemo(() => {
    const n = Math.max(2, Math.floor(plotW / 78)); const out: number[] = [];
    for (let k = 0; k < n; k++) out.push(Math.round((k / (n - 1)) * (vis.length - 1)));
    return [...new Set(out)];
  }, [plotW, vis.length]);
  const tlabel = (t: number, i: number) => {
    const d = new Date(t);
    const day = d.toLocaleDateString([], { day: 'numeric', month: 'short' });
    if (tf === '1d') return day;
    const prevT = labelIdx[labelIdx.indexOf(i) - 1];
    const sameDay = prevT !== undefined && new Date(vis[prevT].t).toDateString() === d.toDateString();
    return sameDay || i === labelIdx[0] ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : day;
  };

  /* ───── helpers to draw ───── */
  const path = (arr: Num[] | undefined) => {
    if (!arr) return '';
    let d = '', pen = false;
    for (let i = start; i < end; i++) {
      const v = arr[i]; if (v === null || v === undefined) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${x(i - start).toFixed(1)} ${y(v).toFixed(1)}`; pen = true;
    }
    return d;
  };
  const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1].map(k => lo + (hi - lo) * k);
  const sr = prefs.inds.includes('sr') ? levels(candles.slice(-300), last?.c ?? 0) : [];
  const inRange = (p: number) => p > lo && p < hi;

  const allLines: ChartLine[] = lines;

  let py = mainH;
  const paneY: Record<string, number> = {};
  panes.forEach(id => { paneY[id] = py; py += subH; });

  const lineCol = upNow ? 'var(--up)' : 'var(--down)';
  const lineD = vis.map((c, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(c.c).toFixed(1)}`).join('');
  const areaD = vis.length ? `${lineD}L${x(vis.length - 1).toFixed(1)} ${padT + plotH}L${x(0).toFixed(1)} ${padT + plotH}Z` : '';

  const overlayVals = OVERLAYS.filter(o => o.id !== 'sr' && prefs.inds.includes(o.id)).map(o => {
    const i = hov ?? len - 1;
    let v: Num | undefined;
    if (o.id === 'bb') v = ind.bb?.mid[i]; else v = (ind as any)[o.id]?.[i];
    return { id: o.id, label: o.label.replace('Bollinger Bands', 'BB 20,2'), color: o.color, v: v ?? null };
  });

  return (
    <div ref={ref} className={`pro-chart ${drawMode ? 'drawing' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <svg width={w} height={h} role="img" aria-label="Interactive price chart">
        <defs>
          <linearGradient id={`ar${uid}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={lineCol} stopOpacity=".28" /><stop offset="1" stopColor={lineCol} stopOpacity="0" /></linearGradient>
          <clipPath id={`cp${uid}`}><rect x="0" y="0" width={plotW + 2} height={mainH} /></clipPath>
        </defs>

        {/* grid + price axis */}
        {ticks.map((t, i) => (
          <g key={i}>
            {prefs.grid && <line x1="0" x2={plotW + PAD_R} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray="2 5" />}
            <text x={w - AXIS + 6} y={y(t) + 3.5} fontSize="10" fill="var(--muted)" fontWeight="600">{fmt(t)}</text>
          </g>
        ))}
        {prefs.grid && labelIdx.map(i => <line key={'v' + i} x1={x(i)} x2={x(i)} y1={padT} y2={h - TIME_H} stroke="var(--line)" strokeDasharray="2 6" opacity=".7" />)}

        <g clipPath={`url(#cp${uid})`}>
          {/* Bollinger */}
          {ind.bb && (<>
            <path d={`${path(ind.bb.up)}`} fill="none" stroke={COLOR.bb} strokeWidth="1" opacity=".8" />
            <path d={`${path(ind.bb.lo)}`} fill="none" stroke={COLOR.bb} strokeWidth="1" opacity=".8" />
            <path d={path(ind.bb.mid)} fill="none" stroke={COLOR.bb} strokeWidth="1" strokeDasharray="3 3" opacity=".6" />
          </>)}

          {/* series */}
          {(prefs.type === 'line' || prefs.type === 'area') && vis.length > 1 && (<>
            {prefs.type === 'area' && <path d={areaD} fill={`url(#ar${uid})`} />}
            <path d={lineD} fill="none" stroke={lineCol} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          </>)}
          {(prefs.type === 'candles' || prefs.type === 'hollow' || prefs.type === 'ha' || prefs.type === 'bars') && vis.map((c, i) => {
            const cx = x(i), isUp = c.c >= c.o, col = isUp ? 'var(--up)' : 'var(--down)';
            const bw = clamp(step * 0.66, 1.6, 15);
            if (prefs.type === 'bars') return (
              <g key={c.t} stroke={col} strokeWidth={clamp(step * 0.18, 1, 2.4)} strokeLinecap="round">
                <line x1={cx} x2={cx} y1={y(c.h)} y2={y(c.l)} /><line x1={cx - bw / 2} x2={cx} y1={y(c.o)} y2={y(c.o)} /><line x1={cx} x2={cx + bw / 2} y1={y(c.c)} y2={y(c.c)} />
              </g>
            );
            const top = y(Math.max(c.o, c.c)), bot = y(Math.min(c.o, c.c));
            const hollow = prefs.type === 'hollow' && isUp;
            return (
              <g key={c.t} className={live && i === vis.length - 1 && offI === 0 ? 'candle-live' : undefined}>
                <line x1={cx} x2={cx} y1={y(c.h)} y2={y(c.l)} stroke={col} strokeWidth="1.3" />
                <rect x={cx - bw / 2} y={top} width={bw} height={Math.max(1.4, bot - top)} rx={Math.min(2, bw / 3)} fill={hollow ? 'var(--card)' : col} stroke={col} strokeWidth={hollow ? 1.4 : 0} />
              </g>
            );
          })}

          {/* moving averages */}
          {(['sma20', 'sma50', 'sma200', 'ema12', 'ema26', 'vwap'] as const).map(id => ind[id] && <path key={id} d={path(ind[id]!)} fill="none" stroke={COLOR[id]} strokeWidth="1.5" strokeLinejoin="round" />)}

          {/* support / resistance */}
          {sr.filter(l => inRange(l.p)).map(l => (
            <g key={l.p}><line x1="0" x2={plotW + PAD_R} y1={y(l.p)} y2={y(l.p)} stroke={l.kind === 'res' ? 'var(--down)' : 'var(--up)'} strokeDasharray="7 5" opacity=".55" /><text x="6" y={y(l.p) - 4} fontSize="9.5" fontWeight="800" fill={l.kind === 'res' ? 'var(--down)' : 'var(--up)'}>{l.kind === 'res' ? 'R' : 'S'} {fmt(l.p)}</text></g>
          ))}

          {/* day range */}
          {prefs.dayRange && last && (() => {
            const dayStart = Math.floor(last.t / 86400000) * 86400000; const day = candles.filter(c => c.t >= dayStart);
            if (!day.length) return null;
            const dh = Math.max(...day.map(c => c.h)), dl = Math.min(...day.map(c => c.l));
            return [dh, dl].map((p, k) => inRange(p) && <g key={k}><line x1="0" x2={plotW + PAD_R} y1={y(p)} y2={y(p)} stroke="var(--muted)" strokeDasharray="1 4" strokeWidth="1.4" /><text x="6" y={y(p) - 4} fontSize="9.5" fontWeight="700" fill="var(--muted)">{k ? 'Day low' : 'Day high'}</text></g>);
          })()}
        </g>

        {/* user, alert and trade lines */}
        {allLines.filter(l => inRange(l.price)).map((l, k) => (
          <g key={k}>
            <line x1="0" x2={plotW + PAD_R} y1={y(l.price)} y2={y(l.price)} stroke={TONE[l.tone]} strokeWidth="1.4" strokeDasharray={l.tone === 'user' || l.tone === 'alert' ? '6 4' : l.tone === 'entry' ? '0' : '3 3'} opacity=".9" />
            <g transform={`translate(${w - AXIS} ${y(l.price) - 8})`}><rect width={AXIS} height="16" rx="5" fill={TONE[l.tone]} /><text x={AXIS / 2} y="11.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#fff">{fmt(l.price)}</text></g>
            <g transform={`translate(8 ${y(l.price) - 17})`}><rect width={l.label.length * 6.2 + 12} height="15" rx="7.5" fill={TONE[l.tone]} /><text x="6" y="10.8" fontSize="9" fontWeight="800" fill="#fff">{l.label}</text></g>
          </g>
        ))}

        {/* last price */}
        {prefs.lastLine && last && inRange(last.c) && (
          <g>
            <line x1="0" x2={plotW + PAD_R} y1={y(last.c)} y2={y(last.c)} stroke={last.c >= last.o ? 'var(--up)' : 'var(--down)'} strokeDasharray="4 3" opacity=".8" />
            <g transform={`translate(${w - AXIS} ${y(last.c) - 9})`}><rect width={AXIS} height="18" rx="6" fill={last.c >= last.o ? 'var(--up)' : 'var(--down)'} /><text x={AXIS / 2} y="12.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#fff">{fmt(last.c)}</text></g>
          </g>
        )}

        {/* sub panes */}
        {panes.map(id => {
          const top = paneY[id], ph = subH - 6, inner = (v: number, a: number, b: number) => top + 14 + (1 - (v - a) / (b - a || 1)) * (ph - 18);
          const idx = hov ?? len - 1;
          const label = PANES.find(p => p.id === id)!;
          let body: React.ReactNode = null, val = '';
          if (id === 'vol') {
            const vm = Math.max(...rawVis.map(c => c.v), 1);
            val = compact(candles[idx]?.v ?? 0);
            body = rawVis.map((c, i) => <rect key={c.t} x={x(i) - clamp(step * 0.33, 0.8, 7)} width={clamp(step * 0.66, 1.6, 14)} y={inner(c.v, 0, vm)} height={Math.max(1, top + ph - 4 - inner(c.v, 0, vm))} fill={c.c >= c.o ? 'var(--up)' : 'var(--down)'} opacity=".45" rx="1.5" />);
          } else if (id === 'rsi' && ind.rsi) {
            const v = ind.rsi[idx]; val = v == null ? '' : v.toFixed(1);
            body = (<>
              <rect x="0" width={plotW + PAD_R} y={inner(70, 0, 100)} height={inner(30, 0, 100) - inner(70, 0, 100)} fill={COLOR.rsi} opacity=".07" />
              {[30, 70].map(l => <line key={l} x1="0" x2={plotW + PAD_R} y1={inner(l, 0, 100)} y2={inner(l, 0, 100)} stroke="var(--muted)" strokeDasharray="3 4" opacity=".6" />)}
              <path d={subPath(ind.rsi, start, end, x, v2 => inner(v2, 0, 100))} fill="none" stroke={COLOR.rsi} strokeWidth="1.6" />
            </>);
          } else if (id === 'macd' && ind.macd) {
            const m = ind.macd; const vals = [...m.line, ...m.signal, ...m.hist].slice().filter((q): q is number => q !== null);
            const slice = (a: Num[]) => a.slice(start, end).filter((q): q is number => q !== null);
            const all = [...slice(m.line), ...slice(m.signal), ...slice(m.hist)]; const mx = Math.max(...all.map(Math.abs), 1e-9);
            void vals; const f = (v2: number) => inner(v2, -mx, mx);
            val = m.hist[idx] == null ? '' : (m.hist[idx] as number).toFixed(digits + 1);
            body = (<>
              <line x1="0" x2={plotW + PAD_R} y1={f(0)} y2={f(0)} stroke="var(--muted)" opacity=".5" />
              {m.hist.slice(start, end).map((v2, i) => v2 !== null && <rect key={i} x={x(i) - clamp(step * 0.3, .7, 6)} width={clamp(step * 0.6, 1.4, 12)} y={Math.min(f(0), f(v2))} height={Math.abs(f(v2) - f(0))} fill={v2 >= 0 ? 'var(--up)' : 'var(--down)'} opacity=".5" />)}
              <path d={subPath(m.line, start, end, x, f)} fill="none" stroke="#3B82F6" strokeWidth="1.5" /><path d={subPath(m.signal, start, end, x, f)} fill="none" stroke="#F59E0B" strokeWidth="1.5" />
            </>);
          } else if (id === 'stoch' && ind.stoch) {
            val = ind.stoch.k[idx] == null ? '' : (ind.stoch.k[idx] as number).toFixed(1);
            body = (<>
              {[20, 80].map(l => <line key={l} x1="0" x2={plotW + PAD_R} y1={inner(l, 0, 100)} y2={inner(l, 0, 100)} stroke="var(--muted)" strokeDasharray="3 4" opacity=".6" />)}
              <path d={subPath(ind.stoch.k, start, end, x, v2 => inner(v2, 0, 100))} fill="none" stroke="#F59E0B" strokeWidth="1.5" /><path d={subPath(ind.stoch.d, start, end, x, v2 => inner(v2, 0, 100))} fill="none" stroke="#3B82F6" strokeWidth="1.5" />
            </>);
          } else if (id === 'atr' && ind.atr) {
            const s2 = ind.atr.slice(start, end).filter((q): q is number => q !== null); const a = Math.min(...s2, Infinity), b = Math.max(...s2, -Infinity);
            val = ind.atr[idx] == null ? '' : (ind.atr[idx] as number).toFixed(digits + 1);
            body = <path d={subPath(ind.atr, start, end, x, v2 => inner(v2, a, b))} fill="none" stroke={COLOR.atr} strokeWidth="1.6" />;
          }
          return (
            <g key={id}>
              <line x1="0" x2={w} y1={top} y2={top} stroke="var(--line)" />
              <text x="8" y={top + 12} fontSize="10" fontWeight="800" fill="var(--muted)">{label.label}<tspan fill="var(--ink)" dx="6">{val}</tspan></text>
              <svg x="0" y="0" width={plotW + 2} height={h} overflow="hidden">{body}</svg>
            </g>
          );
        })}

        {/* time axis */}
        {labelIdx.map(i => <text key={'t' + i} x={i === labelIdx[0] ? 4 : x(i)} y={h - 6} fontSize="9.5" fill="var(--muted)" textAnchor={i === labelIdx[0] ? 'start' : 'middle'} fontWeight="600">{vis[i] ? tlabel(vis[i].t, i) : ''}</text>)}

        {/* crosshair */}
        {hov !== null && (
          <g pointerEvents="none">
            <line x1={x(hov - start)} x2={x(hov - start)} y1={padT} y2={h - TIME_H} stroke="var(--ink)" opacity=".4" strokeDasharray="3 3" />
            <line x1="0" x2={plotW + PAD_R} y1={y(candles[hov].c)} y2={y(candles[hov].c)} stroke="var(--ink)" opacity=".3" strokeDasharray="3 3" />
            <g transform={`translate(${w - AXIS} ${y(candles[hov].c) - 9})`}><rect width={AXIS} height="18" rx="6" fill="var(--ink)" /><text x={AXIS / 2} y="12.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="var(--bg)">{fmt(candles[hov].c)}</text></g>
            <g transform={`translate(${clamp(x(hov - start) - 38, 0, w - 76)} ${h - TIME_H + 1})`}><rect width="76" height="17" rx="6" fill="var(--ink)" /><text x="38" y="12" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="var(--bg)">{new Date(candles[hov].t).toLocaleString([], tf === '1d' ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</text></g>
          </g>
        )}
      </svg>

      {/* legend */}
      {cur && (
        <div className="pc-legend">
          <div className="pc-ohlc">
            <span>O <b>{fmt(cur.o)}</b></span><span>H <b>{fmt(cur.h)}</b></span><span>L <b>{fmt(cur.l)}</b></span><span>C <b>{fmt(cur.c)}</b></span>
            <span className={chg >= 0 ? 'up' : 'down'}>{chg >= 0 ? '+' : ''}{chg.toFixed(2)}%</span>
            {cur.v > 0 && <span>Vol <b>{compact(cur.v)}</b></span>}
          </div>
          {overlayVals.length > 0 && <div className="pc-inds">{overlayVals.map(o => <span key={o.id} style={{ color: o.color }}>{o.label} <b>{o.v === null ? '–' : fmt(o.v)}</b></span>)}</div>}
        </div>
      )}

      {/* zoom + jump */}
      <div className="pc-zoom">
        <button onClick={() => setCount(c => clamp(Math.round(c * 0.75), 15, Math.max(15, Math.min(300, len))))} aria-label="Zoom in"><Icon name="plus" size={16} sw={2.6} /></button>
        <button onClick={() => setCount(c => clamp(Math.round(c * 1.33), 15, Math.max(15, Math.min(300, len))))} aria-label="Zoom out"><Icon name="minus" size={16} sw={2.6} /></button>
      </div>
      {offI > 0 && <button className="pc-latest" onClick={() => { setOff(0); setHoverAbs(null); }}>Latest <Icon name="chevR" size={14} sw={3} /></button>}
      {hov !== null && <button className="pc-clear" onClick={() => setHoverAbs(null)} aria-label="Clear crosshair"><Icon name="x" size={14} sw={3} /></button>}
      {drawMode && <div className="pc-hint">Tap the chart to place a line</div>}
    </div>
  );
}

function subPath(arr: Num[], start: number, end: number, x: (i: number) => number, f: (v: number) => number) {
  let d = '', pen = false;
  for (let i = start; i < end; i++) { const v = arr[i]; if (v === null || v === undefined) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${x(i - start).toFixed(1)} ${f(v).toFixed(1)}`; pen = true; }
  return d;
}
