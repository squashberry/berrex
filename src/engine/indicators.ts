import type { Candle } from './market';

export type Num = number | null;

export function smaS(v: number[], n: number): Num[] {
  const out: Num[] = []; let sum = 0;
  v.forEach((x, i) => { sum += x; if (i >= n) sum -= v[i - n]; out.push(i >= n - 1 ? sum / n : null); });
  return out;
}
export function emaS(v: number[], n: number): Num[] {
  const k = 2 / (n + 1); const out: Num[] = []; let p: number | null = null;
  v.forEach((x, i) => {
    if (i < n - 1) { out.push(null); return; }
    if (p === null) { p = v.slice(0, n).reduce((a, b) => a + b, 0) / n; out.push(p); return; }
    p = (x - p) * k + p; out.push(p);
  });
  return out;
}
export function bollinger(v: number[], n = 20, k = 2) {
  const mid = smaS(v, n);
  const up: Num[] = [], lo: Num[] = [];
  v.forEach((_, i) => {
    const m = mid[i];
    if (m === null) { up.push(null); lo.push(null); return; }
    let s = 0; for (let j = i - n + 1; j <= i; j++) s += (v[j] - m) ** 2;
    const sd = Math.sqrt(s / n); up.push(m + k * sd); lo.push(m - k * sd);
  });
  return { mid, up, lo };
}
export function rsiS(v: number[], n = 14): Num[] {
  const out: Num[] = v.map(() => null);
  if (v.length <= n) return out;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = v[i] - v[i - 1]; g += Math.max(d, 0); l += Math.max(-d, 0); }
  g /= n; l /= n;
  out[n] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  for (let i = n + 1; i < v.length; i++) {
    const d = v[i] - v[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }
  return out;
}
export function macdS(v: number[], f = 12, s = 26, sg = 9) {
  const ef = emaS(v, f), es = emaS(v, s);
  const line: Num[] = v.map((_, i) => (ef[i] !== null && es[i] !== null ? (ef[i] as number) - (es[i] as number) : null));
  const first = line.findIndex(x => x !== null);
  const sig: Num[] = v.map(() => null);
  if (first >= 0) {
    const sub = emaS(line.slice(first) as number[], sg);
    sub.forEach((x, i) => { sig[first + i] = x; });
  }
  const hist: Num[] = line.map((x, i) => (x !== null && sig[i] !== null ? x - (sig[i] as number) : null));
  return { line, signal: sig, hist };
}
export function stochS(c: Candle[], n = 14, d = 3) {
  const k: Num[] = c.map((x, i) => {
    if (i < n - 1) return null;
    let hi = -Infinity, lo = Infinity;
    for (let j = i - n + 1; j <= i; j++) { hi = Math.max(hi, c[j].h); lo = Math.min(lo, c[j].l); }
    return hi === lo ? 50 : ((x.c - lo) / (hi - lo)) * 100;
  });
  const dd: Num[] = k.map((_, i) => {
    const w = k.slice(Math.max(0, i - d + 1), i + 1);
    return w.length === d && w.every(x => x !== null) ? (w as number[]).reduce((a, b) => a + b, 0) / d : null;
  });
  return { k, d: dd };
}
export function atrS(c: Candle[], n = 14): Num[] {
  const tr = c.map((x, i) => (i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - c[i - 1].c), Math.abs(x.l - c[i - 1].c))));
  const out: Num[] = c.map(() => null);
  if (c.length < n) return out;
  let a = tr.slice(0, n).reduce((x, y) => x + y, 0) / n; out[n - 1] = a;
  for (let i = n; i < c.length; i++) { a = (a * (n - 1) + tr[i]) / n; out[i] = a; }
  return out;
}
/** Session VWAP, reset each UTC day. Returns nulls when the feed carries no volume. */
export function vwapS(c: Candle[]): Num[] {
  let pv = 0, vv = 0, day = -1;
  return c.map(x => {
    const d = Math.floor(x.t / 86400000);
    if (d !== day) { day = d; pv = 0; vv = 0; }
    pv += ((x.h + x.l + x.c) / 3) * x.v; vv += x.v;
    return vv > 0 ? pv / vv : null;
  });
}
export function heikinAshi(c: Candle[]): Candle[] {
  const out: Candle[] = [];
  c.forEach((x, i) => {
    const close = (x.o + x.h + x.l + x.c) / 4;
    const open = i === 0 ? (x.o + x.c) / 2 : (out[i - 1].o + out[i - 1].c) / 2;
    out.push({ t: x.t, o: open, c: close, h: Math.max(x.h, open, close), l: Math.min(x.l, open, close), v: x.v });
  });
  return out;
}
/** Nearest swing-based support / resistance, clustered. */
export function levels(c: Candle[], price: number) {
  const hits: number[] = [];
  for (let i = 3; i < c.length - 3; i++) {
    const hi = c[i].h, lo = c[i].l;
    if ([1, 2, 3].every(k => hi >= c[i - k].h && hi >= c[i + k].h)) hits.push(hi);
    if ([1, 2, 3].every(k => lo <= c[i - k].l && lo <= c[i + k].l)) hits.push(lo);
  }
  const tol = price * 0.0015;
  const groups: { p: number; n: number }[] = [];
  hits.sort((a, b) => a - b).forEach(h => {
    const g = groups.find(x => Math.abs(x.p - h) <= tol);
    if (g) { g.p = (g.p * g.n + h) / (g.n + 1); g.n++; } else groups.push({ p: h, n: 1 });
  });
  const strong = groups.filter(g => g.n >= 2);
  const pool = strong.length >= 2 ? strong : groups;
  const above = pool.filter(g => g.p > price).sort((a, b) => a.p - b.p).slice(0, 2).map(g => ({ p: g.p, kind: 'res' as const }));
  const below = pool.filter(g => g.p < price).sort((a, b) => b.p - a.p).slice(0, 2).map(g => ({ p: g.p, kind: 'sup' as const }));
  return [...above, ...below];
}
