import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cancelSubscription, currentPlan, PLANS } from '../engine/plans';
import { AssetIcon, Button, Confetti, Delta, Empty, Field, Segmented, Stepper, Toggle, LivePrice } from '../ui/kit';
import { Icon, type IconName } from '../lib/icons';
import { Avatar } from '../ui/shared';
import { BY_SYM, INSTRUMENTS } from '../engine/instruments';
import { fmtPrice, toUsd, useMarket, market } from '../engine/market';
import { stories, TIPS } from '../engine/content';
import { useLiveData } from '../engine/live';
import { nav, useNav, type SortKey } from '../store/nav';
import { auth } from '../store/auth';
import { signOut } from '../engine/auth';
import { settings, useSettings, addAlert, savePlan, AVATARS } from '../store/settings';
import { closeAll, cancelPending, resetDemo } from '../store/demo';
import { toast } from '../store/toast';
import { ago, uid, usd } from '../lib/fmt';

type P = { params: any; close: () => void };

export function SheetHead({ title, sub, onClose, right }: { title: ReactNode; sub?: ReactNode; onClose?: () => void; right?: ReactNode }) {
  return (
    <div className="sheet-head">
      <div><h2>{title}</h2>{sub && <small>{sub}</small>}</div>
      {right}
      {onClose && <button className="circle-btn sm" onClick={onClose} aria-label="Close"><Icon name="x" size={18} sw={2.4} /></button>}
    </div>
  );
}

/* ───────── Search ───────── */
export function SearchSheet({ close }: P) {
  const [q, setQ] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  const { quotes } = useMarket();
  const { mode } = useNav();
  useEffect(() => { const t = window.setTimeout(() => ref.current?.focus(), 350); return () => window.clearTimeout(t); }, []);
  const term = q.trim().toLowerCase();
  const res = useMemo(() => INSTRUMENTS.filter(i => !term || i.sym.toLowerCase().includes(term) || i.name.toLowerCase().includes(term) || i.cat.includes(term)).slice(0, 12), [term]);
  const go = (sym: string) => { close(); window.setTimeout(() => nav.push(mode === 'demo' ? 'dasset' : 'asset', { sym }), 120); };
  const quick: { icon: IconName; label: string; run: () => void }[] = [
    { icon: 'calc', label: 'Risk calculator', run: () => nav.push('risk') }, { icon: 'calendar', label: 'Calendar', run: () => nav.push('calendar') },
    { icon: 'book', label: 'Learn', run: () => nav.push('learn') }, { icon: 'grid', label: 'Heatmap', run: () => nav.push('heatmap') },
  ];
  return (
    <div className="sheet-body full">
      <div className="search-row">
        <div className="search-box big"><Icon name="search" size={20} /><input ref={ref} value={q} onChange={e => setQ(e.target.value)} placeholder="Search markets, tools…" aria-label="Search" /></div>
        <button className="link-btn" onClick={close}>Cancel</button>
      </div>
      {!term && mode === 'main' && <div className="chip-wrap">{quick.map(x => <button key={x.label} className="chip" onClick={() => { close(); window.setTimeout(x.run, 120); }}><Icon name={x.icon} size={14} /> {x.label}</button>)}</div>}
      <h3 className="group-title">{term ? `${res.length} result${res.length === 1 ? '' : 's'}` : 'Popular markets'}</h3>
      <div className="list card-list">
        {res.map(i => (
          <button key={i.sym} className="asset-row simple" onClick={() => go(i.sym)}>
            <AssetIcon sym={i.sym} size={40} />
            <span className="ar-name"><b>{i.name}</b><small>{i.sym} · {i.cat}</small></span>
            <span className="ar-price"><b><LivePrice sym={i.sym} /></b><Delta v={quotes[i.sym].change} plain /></span>
          </button>
        ))}
      </div>
      {!res.length && <Empty icon="search" title="Nothing matches" text={`No markets found for “${q}”.`} />}
    </div>
  );
}

/* ───────── Notifications ───────── */
const KIND_ICON: Record<string, IconName> = { alert: 'bell', demo: 'rocket', system: 'sparkle', market: 'markets', signal: 'bolt' };
/** Auto signals: Pro Plus gets a notification when a strong setup appears. */
function AutoSignalCard({ close }: { close: () => void }) {
  const s = useSettings();
  const plan = currentPlan();
  const unlocked = plan === 'plus';
  const cfg = s.autoSignal ?? { on: false, min: 80 as const };
  const set = (patch: Partial<typeof cfg>) => settings.set({ autoSignal: { ...cfg, ...patch } });
  const getPro = () => { close(); window.setTimeout(() => nav.push('plans', { focus: 'plus' }), 320); };
  const on = unlocked && cfg.on;
  return (
    <div className={`auto-signal ${on ? 'on' : ''} ${unlocked ? '' : 'locked'}`}>
      <div className="as-top">
        <span className="as-ico"><Icon name="bolt" size={22} sw={2.4} /></span>
        <span className="as-text">
          <b>Auto signals <em className="pro-badge"><Icon name="star" size={10} fill="currentColor" />{PLANS.plus.name.toUpperCase()}</em></b>
          <small>Get notified the moment a high-strength setup appears, even when you are not looking.</small>
        </span>
        {unlocked
          ? <Toggle on={cfg.on} onChange={v => set({ on: v })} label="Auto signals" />
          : <span className="as-lock" aria-hidden="true"><Icon name="lock" size={16} sw={2.6} /></span>}
      </div>
      <div className={`as-body ${unlocked && !cfg.on ? 'off' : ''}`}>
        <small className="as-label">Notify me at</small>
        <div className="as-chips" role="group" aria-label="Minimum signal strength">
          {([70, 80, 90] as const).map(v => (
            <button key={v} className={cfg.min === v ? 'chip on' : 'chip'} disabled={!unlocked || !cfg.on} onClick={() => set({ min: v })}>{v}%+</button>
          ))}
        </div>
      </div>
      {unlocked
        ? <p className="as-note">{cfg.on ? `You will get a notification here for every signal at ${cfg.min}% strength or more.` : 'Switch on to receive strong signals automatically.'}</p>
        : <button className="as-cta" onClick={getPro}><Icon name="star" size={16} fill="currentColor" /> Get Pro Plus<small>to unlock auto signals</small></button>}
    </div>
  );
}

export function NotificationsSheet({ close }: P) {
  const { notifs } = useSettings();
  useEffect(() => { const t = window.setTimeout(() => settings.set(s => ({ notifs: s.notifs.map(n => ({ ...n, read: true })) })), 1400); return () => window.clearTimeout(t); }, []);
  return (
    <div className="sheet-body full">
      <SheetHead title="Notifications" sub={`${notifs.length} total`} onClose={close} right={notifs.length ? <button className="pill-btn" onClick={() => settings.set({ notifs: [] })}>Clear</button> : undefined} />
      <AutoSignalCard close={close} />
      {notifs.length ? (
        <div className="list card-list">
          {notifs.map(n => (
            <div key={n.id} className={n.read ? 'notif' : 'notif unread'}>
              <span className={`notif-ico ${n.kind}`}><Icon name={KIND_ICON[n.kind]} size={20} /></span>
              <span><b>{n.title}</b><small>{n.body}</small><em>{ago(n.ts)}</em></span>
            </div>
          ))}
        </div>
      ) : <Empty icon="bell" title="All caught up" text="Alerts and demo-order updates will appear here." action="Create alert" onAction={() => nav.sheet('alert', {})} />}
    </div>
  );
}

/* ───────── Alert editor ───────── */
export function AlertSheet({ params, close }: P) {
  const existing = params.id ? settings.get().alerts.find(a => a.id === params.id) : undefined;
  const [sym, setSym] = useState<string>(existing?.sym ?? params.sym ?? 'EUR/USD');
  const i = BY_SYM[sym];
  const q = market.get().quotes[sym];
  const [cond, setCond] = useState<'above' | 'below'>(existing?.cond ?? 'above');
  const [price, setPrice] = useState<number>(existing?.price ?? params.price ?? Number((q.price * 1.005).toFixed(i.digits)));
  const [note, setNote] = useState(existing?.note ?? '');
  const changeSym = (s: string) => { setSym(s); const x = market.get().quotes[s]; setPrice(Number((x.price * (cond === 'above' ? 1.005 : 0.995)).toFixed(BY_SYM[s].digits))); };
  const dist = (price / q.price - 1) * 100;
  const bad = !(price > 0) || (cond === 'above' && price <= q.price) || (cond === 'below' && price >= q.price);
  const save = () => {
    if (existing) settings.set(s => ({ alerts: s.alerts.map(a => a.id === existing.id ? { ...a, sym, cond, price, note, firedAt: undefined } : a) }));
    else addAlert({ sym, cond, price, note });
    toast.push({ title: existing ? 'Alert updated' : 'Alert created', body: `${sym} ${cond} ${fmtPrice(sym, price)}`, tone: 'ok', icon: 'bell' });
    close();
  };
  return (
    <div className="sheet-body">
      <SheetHead title={existing ? 'Edit alert' : 'New price alert'} sub="Get notified when price crosses a level" onClose={close} />
      <Field label="Market"><select className="input select" value={sym} onChange={e => changeSym(e.target.value)}>{INSTRUMENTS.map(x => <option key={x.sym} value={x.sym}>{x.sym} · {x.name}</option>)}</select></Field>
      <div className="now-row"><small>Current price</small><b><LivePrice sym={sym} /></b></div>
      <Segmented value={cond} onChange={setCond} options={[{ id: 'above', label: 'Rises above' }, { id: 'below', label: 'Falls below' }]} />
      <Field label="Trigger price" hint={<span className={bad ? 'down' : ''}>{bad ? `Must be ${cond} the current price.` : `${dist >= 0 ? '+' : ''}${dist.toFixed(2)}% from now`}</span>}>
        <Stepper value={price} onChange={setPrice} step={Math.max(i.pip * 10, 10 ** -i.digits)} min={0} digits={i.digits} />
      </Field>
      <div className="chip-wrap">{[-2, -1, 1, 2].map(p => <button key={p} className="chip" onClick={() => { setCond(p > 0 ? 'above' : 'below'); setPrice(Number((q.price * (1 + p / 100)).toFixed(i.digits))); }}>{p > 0 ? '+' : ''}{p}%</button>)}</div>
      <Field label="Note (optional)"><input className="input" value={note} maxLength={60} onChange={e => setNote(e.target.value)} placeholder="Why this level matters" /></Field>
      <Button full size="lg" disabled={bad} icon="bell" onClick={save}>{existing ? 'Save changes' : 'Create alert'}</Button>
    </div>
  );
}

/* ───────── Converter ───────── */
const CCY = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD', 'BTC', 'ETH', 'SOL', 'XAU', 'XAG'];
export function ConverterSheet({ close }: P) {
  const [amt, setAmt] = useState(1000);
  const [from, setFrom] = useState('USD');
  const [to, setTo] = useState('EUR');
  const { quotes } = useMarket();
  const out = (amt * toUsd(from, quotes)) / toUsd(to, quotes);
  const rate = toUsd(from, quotes) / toUsd(to, quotes);
  const d = (c: string) => (['BTC', 'ETH', 'XAU'].includes(c) ? 6 : c === 'JPY' ? 2 : 4);
  return (
    <div className="sheet-body">
      <SheetHead title="Currency converter" sub="Using live simulated rates" onClose={close} />
      <div className="conv">
        <div className="conv-box"><small>You send</small><div><input inputMode="decimal" value={amt} onChange={e => setAmt(Number(e.target.value) || 0)} aria-label="Amount" /><select value={from} onChange={e => setFrom(e.target.value)} aria-label="From">{CCY.map(c => <option key={c}>{c}</option>)}</select></div></div>
        <button className="swap-btn" onClick={() => { setFrom(to); setTo(from); }} aria-label="Swap"><Icon name="swap" size={20} sw={2.4} /></button>
        <div className="conv-box out"><small>They receive</small><div><b>{out.toLocaleString('en-US', { maximumFractionDigits: out < 1 ? 8 : 4 })}</b><select value={to} onChange={e => setTo(e.target.value)} aria-label="To">{CCY.map(c => <option key={c}>{c}</option>)}</select></div></div>
      </div>
      <div className="now-row"><small>Rate</small><b>1 {from} = {rate.toFixed(d(to))} {to}</b></div>
      <Button full kind="soft" onClick={close}>Done</Button>
    </div>
  );
}

/* ───────── Holding editor ───────── */
export function HoldingSheet({ params, close }: P) {
  const existing = params.id ? settings.get().holdings.find(h => h.id === params.id) : undefined;
  const [sym, setSym] = useState(existing?.sym ?? 'BTC/USD');
  const [qty, setQty] = useState(existing?.qty ?? 1);
  const [avg, setAvg] = useState(existing?.avg ?? market.get().quotes['BTC/USD'].price);
  const i = BY_SYM[sym];
  const live = market.get().quotes[sym].price;
  const valid = qty > 0 && avg > 0;
  const save = () => {
    if (existing) settings.set(s => ({ holdings: s.holdings.map(h => h.id === existing.id ? { ...h, sym, qty, avg } : h) }));
    else settings.set(s => ({ holdings: [...s.holdings, { id: uid(), sym, qty, avg, created: Date.now() }] }));
    toast.push({ title: existing ? 'Holding updated' : 'Holding added', body: `${qty} ${i.base}`, tone: 'ok', icon: 'wallet' });
    close();
  };
  return (
    <div className="sheet-body">
      <SheetHead title={existing ? 'Edit holding' : 'Add holding'} sub="Track what you own" onClose={close} />
      <Field label="Asset"><select className="input select" value={sym} onChange={e => { setSym(e.target.value); setAvg(Number(market.get().quotes[e.target.value].price.toFixed(BY_SYM[e.target.value].digits))); }}>{INSTRUMENTS.map(x => <option key={x.sym} value={x.sym}>{x.sym} · {x.name}</option>)}</select></Field>
      <div className="two-col">
        <Field label={`Quantity (${i.base})`}><input className="input" inputMode="decimal" value={qty} onChange={e => setQty(Number(e.target.value) || 0)} /></Field>
        <Field label="Average buy price"><input className="input" inputMode="decimal" value={avg} onChange={e => setAvg(Number(e.target.value) || 0)} /></Field>
      </div>
      <div className="now-row"><small>Value now</small><b>{usd(qty * live)}</b></div>
      <div className="now-row"><small>Unrealised P/L</small><b className={live >= avg ? 'up' : 'down'}>{valid ? `${live >= avg ? '+' : '-'}${usd(Math.abs((live - avg) * qty))}` : '—'}</b></div>
      <Button full size="lg" disabled={!valid} onClick={save}>{existing ? 'Save changes' : 'Add to wallet'}</Button>
      {existing && <Button full kind="ghost" icon="trash" onClick={() => nav.sheet('confirm', { title: 'Remove this holding?', text: `${existing.qty} ${BY_SYM[existing.sym].base} will be removed from your wallet.`, ok: 'Remove', danger: true, action: 'removeHolding', arg: existing.id, closeParent: true })}>Remove holding</Button>}
    </div>
  );
}

/* ───────── Profile editor ───────── */
export function EditProfileSheet({ close }: P) {
  const s = useSettings();
  const [name, setName] = useState(s.profile?.name ?? '');
  const [email, setEmail] = useState(s.profile?.email ?? '');
  const [avatar, setAvatar] = useState(s.profile?.avatar ?? 0);
  const ok = name.trim().length >= 2;
  return (
    <div className="sheet-body">
      <SheetHead title="Edit profile" onClose={close} />
      <div className="avatar-row">{AVATARS.map((c, k) => <button key={c} className={k === avatar ? 'av on' : 'av'} style={{ background: c, color: c === '#FFDD2A' ? '#111' : '#fff' }} onClick={() => setAvatar(k)} aria-label={`Colour ${k + 1}`}>{(name.trim()[0] ?? 'B').toUpperCase()}</button>)}</div>
      <Field label="Name"><input className="input" value={name} onChange={e => setName(e.target.value)} /></Field>
      <Field label="Email"><input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} /></Field>
      <Button full size="lg" disabled={!ok} onClick={() => { settings.set(p => ({ profile: { ...(p.profile ?? { joined: Date.now() }), name: name.trim(), email: email.trim(), avatar } })); toast.push({ title: 'Profile saved', tone: 'ok' }); close(); }}>Save</Button>
    </div>
  );
}
export function AvatarSheet({ close }: P) {
  return <div className="sheet-body"><SheetHead title="Avatar" onClose={close} /><div className="avatar-row"><Avatar size={64} /></div><Button full kind="soft" onClick={close}>Done</Button></div>;
}

/* ───────── News reader ───────── */
export function NewsSheet({ params, close }: P) {
  const { quotes } = useMarket();
  const live = useLiveData();
  const s = useMemo(() => stories().find(x => x.id === params.id), [params.id, quotes, live.newsUpdatedAt]);
  if (!s) return <div className="sheet-body full"><SheetHead title="Story" onClose={close} /><Empty icon="news" title="Story expired" text="Headlines refresh with the market." /></div>;
  return (
    <div className="sheet-body full">
      <SheetHead title={s.tag} sub={`${s.mins}m ago · ${s.read} min read`} onClose={close} />
      <article className="article">
        <h1>{s.title}</h1>
        <button className="card link-card" onClick={() => { close(); window.setTimeout(() => nav.push('asset', { sym: s.sym }), 150); }}>
          <AssetIcon sym={s.sym} size={40} /><span><b>{BY_SYM[s.sym].name}</b><small>{s.sym}</small></span><span className="ar-price"><b><LivePrice sym={s.sym} /></b><Delta v={quotes[s.sym].change} plain /></span>
        </button>
        {s.body.split('\n\n').map((p, k) => <p key={k}>{p}</p>)}
        <div className="split-btns"><Button kind="soft" icon="bell" full onClick={() => nav.sheet('alert', { sym: s.sym })}>Set alert</Button><Button kind="soft" icon="star" full onClick={() => { settings.set(x => ({ watch: x.watch.includes(s.sym) ? x.watch : [...x.watch, s.sym] })); toast.push({ title: 'Added to watchlist', body: s.sym, tone: 'ok', icon: 'star' }); }}>Watch</Button></div>
        <p className="fine">Auto-written from simulated prices. Not real news or advice.</p>
      </article>
    </div>
  );
}

/* ───────── Order review (trade plan) ───────── */
export function ReviewSheet({ params: p, close }: P) {
  const i = BY_SYM[p.sym];
  const fmt = (n: number) => fmtPrice(p.sym, n);
  const plan = { sym: p.sym, side: p.side, type: p.type, size: p.size, price: p.price, sl: p.sl, tp: p.tp };
  const done = (title: string, text: string) => nav.sheet('success', { title, text, icon: 'check' });
  const save = () => { savePlan(plan); done('Plan saved', `Your ${p.side} plan for ${p.sym} is in your Wallet.`); };
  const broker = () => { savePlan(plan); window.open(settings.get().brokerUrl, '_blank', 'noopener,noreferrer'); done('Plan saved', 'Your plan is saved. Place the trade with your broker in the tab that just opened.'); };
  return (
    <div className="sheet-body">
      <SheetHead title="Review trade plan" sub="Nothing is sent from BerreX" onClose={close} />
      <section className="card review">
        <div className="rv-top"><AssetIcon sym={p.sym} size={44} /><div><b>{p.side === 'buy' ? 'Buy' : 'Sell'} {p.sym}</b><small>{p.type} order · {p.size} {i.sizeLabel}</small></div><span className={`tag ${p.side === 'buy' ? 'high-up' : 'high-down'}`}>{p.side.toUpperCase()}</span></div>
        <div><span>Entry</span><b>{fmt(p.price)}</b></div>
        {p.sl !== undefined && <div><span>Stop loss</span><b className="down">{fmt(p.sl)}</b></div>}
        {p.tp !== undefined && <div><span>Take profit</span><b className="up">{fmt(p.tp)}</b></div>}
        <div><span>Leverage</span><b>1:{p.lev}</b></div>
        <div><span>Margin</span><b>{usd(p.margin)}</b></div>
        {p.risk !== undefined && <div><span>Max risk</span><b className="down">-{usd(p.risk)}</b></div>}
        {p.reward !== undefined && <div><span>Target reward</span><b className="up">+{usd(p.reward)}</b></div>}
      </section>
      <Button full size="lg" icon="bookmark" onClick={save}>Save plan</Button>
      <Button full kind="dark" icon="ext" onClick={broker}>Save & open broker</Button>
      <Button full kind="soft" icon="rocket" onClick={() => { close(); nav.pop(); window.setTimeout(() => { nav.switchMode('demo'); window.setTimeout(() => nav.sheet('dorder', { sym: p.sym, side: p.side }), 1400); }, 330); }}>Practice this in demo</Button>
    </div>
  );
}

/* ───────── Dialogs ───────── */
export function SuccessDialog({ params, close }: P) {
  const [b] = useState(1);
  return (
    <div className="dialog-body center success">
      <div className="success-badge"><svg viewBox="0 0 52 52" width="64" height="64"><circle cx="26" cy="26" r="24" fill="none" stroke="#111" strokeWidth="3" className="ck-ring" /><path d="m14 27 8 8 16-17" fill="none" stroke="#111" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" className="ck-path" /></svg></div>
      <h2>{params.title}</h2><p>{params.text}</p>
      <Button full onClick={() => { nav.closeAllSheets(); if (params.popPage) nav.pop(); if (params.tab) nav.tab(params.tab); }}>{params.cta ?? 'Done'}</Button>
      {params.secondary && <Button full kind="ghost" onClick={() => { close(); params.secondary.run?.(); }}>{params.secondary.label}</Button>}
      <Confetti burst={b} />
    </div>
  );
}

export function TipDialog({ params, close }: P) {
  const t = TIPS[(params.i ?? 0) % TIPS.length];
  const go = () => {
    close();
    window.setTimeout(() => {
      if (t.go === 'demo') nav.switchMode('demo'); else if (t.go === 'alert') nav.sheet('alert', {}); else nav.push(t.go);
    }, 200);
  };
  return (
    <div className="dialog-body center">
      <span className="tip-ico"><Icon name={t.icon as IconName} size={30} /></span>
      <small className="eyebrow">QUICK TIP</small>
      <h2>{t.title}</h2><p>{t.text}</p>
      <Button full onClick={go}>{t.cta}</Button>
      <button className="link-btn" onClick={close}>Maybe later</button>
      <button className="link-btn dim" onClick={() => { settings.set({ tips: false }); close(); }}>Don’t show tips</button>
    </div>
  );
}

export function ConfirmDialog({ params, close }: P) {
  const run = () => {
    switch (params.action) {
      case 'signout': void signOut().finally(() => { auth.clear(); nav.closeAllSheets(); nav.popToRoot(); nav.tab('home'); toast.push({ title: 'Signed out', body: 'You are browsing as a guest', tone: 'info', icon: 'check' }); }); return;
      case 'clearHoldings': settings.set({ holdings: [], sample: false }); break;
      case 'removeHolding': settings.set(s => ({ holdings: s.holdings.filter(h => h.id !== params.arg) })); if (params.closeParent) { nav.closeAllSheets(); toast.push({ title: 'Holding removed', tone: 'info', icon: 'trash' }); return; } break;
      case 'resetDemo': resetDemo(); toast.push({ title: 'Demo account reset', body: 'Back to $10,000', tone: 'ok', icon: 'refresh' }); break;
      case 'closeAll': { const pnl = closeAll(); toast.push({ title: 'All positions closed', body: `${pnl >= 0 ? '+' : '-'}${usd(Math.abs(pnl))}`, tone: pnl >= 0 ? 'ok' : 'bad', icon: 'check' }); break; }
      case 'cancelPending': cancelPending(params.arg); toast.push({ title: 'Order cancelled', tone: 'info', icon: 'x' }); break;
      case 'cancelPlan': void cancelSubscription().then(r => { if (r.ok) { settings.set({ sub: undefined }); toast.push({ title: 'Plan cancelled', tone: 'info', icon: 'check' }); } else toast.push({ title: 'Could not cancel', body: r.error, tone: 'bad', icon: 'info' }); }); break;
      case 'erase':
        try { Object.keys(localStorage).filter(k => k.startsWith('berrex2:')).forEach(k => localStorage.removeItem(k)); } catch { /* ignore */ }
        window.location.reload(); return;
    }
    close();
  };
  return (
    <div className="dialog-body center">
      <span className={params.danger ? 'tip-ico danger' : 'tip-ico'}><Icon name={params.danger ? 'trash' : 'info'} size={28} /></span>
      <h2>{params.title}</h2><p>{params.text}</p>
      <div className="split-btns"><Button kind="ghost" full onClick={close}>Cancel</Button><Button full kind={params.danger ? 'sell' : 'primary'} onClick={run}>{params.ok ?? 'Confirm'}</Button></div>
    </div>
  );
}

/* ───────── Small sheets ───────── */
export function ThemeSheet({ close }: P) {
  const { theme } = useSettings();
  const opts: { id: 'light' | 'dark' | 'auto'; label: string; sub: string; icon: IconName }[] = [{ id: 'light', label: 'Light', sub: 'Glossy white and yellow', icon: 'sun' }, { id: 'dark', label: 'Dark', sub: 'Easy on the eyes at night', icon: 'moon' }, { id: 'auto', label: 'Match system', sub: 'Follow your device', icon: 'sliders' }];
  return (
    <div className="sheet-body">
      <SheetHead title="Appearance" onClose={close} />
      <div className="list card-list">{opts.map(o => <button key={o.id} className={theme === o.id ? 'set-row on' : 'set-row'} onClick={() => settings.set({ theme: o.id })}><span className="set-ico"><Icon name={o.icon} size={20} /></span><span className="set-text"><b>{o.label}</b><small>{o.sub}</small></span>{theme === o.id && <Icon name="check" size={20} sw={3} />}</button>)}</div>
      <Button full onClick={close}>Done</Button>
    </div>
  );
}

export function RiskNoticeSheet({ close }: P) {
  return (
    <div className="sheet-body">
      <SheetHead title="Risk notice" onClose={close} />
      <div className="prose-sheet">
        <p><b>BerreX is an educational tool.</b> All prices, headlines and calendar entries are simulated and are not real market data.</p>
        <p>No order is ever sent to a broker. Trade plans are notes you can take to a platform of your choice.</p>
        <p>Trading leveraged products such as forex, CFDs and crypto carries a high risk of losing money quickly. Never risk money you cannot afford to lose.</p>
      </div>
      <Button full onClick={close}>I understand</Button>
    </div>
  );
}

const SORTS: { id: SortKey; label: string; icon: IconName }[] = [{ id: 'default', label: 'Default', icon: 'grid' }, { id: 'gainers', label: 'Top gainers', icon: 'up' }, { id: 'losers', label: 'Top losers', icon: 'down' }, { id: 'az', label: 'A to Z', icon: 'filter' }, { id: 'price', label: 'Highest price', icon: 'bolt' }];
export function SortSheet({ close }: P) {
  const { sort } = useNav();
  return (
    <div className="sheet-body">
      <SheetHead title="Sort markets" onClose={close} />
      <div className="list card-list">{SORTS.map(o => <button key={o.id} className={sort === o.id ? 'set-row on' : 'set-row'} onClick={() => { nav.setSort(o.id); close(); }}><span className="set-ico"><Icon name={o.icon} size={20} /></span><span className="set-text"><b>{o.label}</b></span>{sort === o.id && <Icon name="check" size={20} sw={3} />}</button>)}</div>
    </div>
  );
}
export { Toggle };
