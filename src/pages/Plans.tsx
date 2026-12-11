import { useMemo, useState } from 'react';
import { Button, Chips, Empty, Field, PageHeader, SectionHead, Segmented } from '../ui/kit';
import { Icon, type IconName } from '../lib/icons';
import { AiOrb } from './Analyse';
import { SheetHead } from '../sheets/Sheets';
import { nav } from '../store/nav';
import { settings, useSettings } from '../store/settings';
import { toast } from '../store/toast';
import {
  COMPARE, FAQ, PLANS, RATES, activeCurrency, detectRegion, money, perMonth, planPrice, planUi, regionName, startCheckout, usePlanUi, validatePromo, yearlySavePct,
  type CompareRow, type Period, type PlanId,
} from '../engine/plans';

type Paid = Exclude<PlanId, 'free'>;

/* ───────── Billing + currency controls ───────── */
function Controls() {
  const ui = usePlanUi();
  const local = ui.cur !== 'USD';
  return (
    <div className="plan-controls">
      <Segmented value={ui.period} onChange={(period: Period) => planUi.set({ period })} options={[{ id: 'monthly', label: 'Monthly' }, { id: 'yearly', label: <>Yearly <em className="save-pill">Save {Math.max(yearlySavePct('pro'), yearlySavePct('plus'))}%</em></> }]} />
      <div className="cur-row">
        {local ? (
          <Segmented compact value={ui.local ? 'local' : 'usd'} onChange={v => planUi.set({ local: v === 'local' })} options={[{ id: 'usd', label: 'USD' }, { id: 'local', label: ui.cur }]} />
        ) : <span className="cur-note">Prices in US Dollars</span>}
        <button className="link-btn" onClick={() => nav.sheet('currency')}>{local ? 'Change currency' : 'Show local currency'}</button>
      </div>
    </div>
  );
}
const currencySymbol = (c: string) => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find(p => p.type === 'currency')?.value ?? c; } catch { return c; } };

/* ───────── Page ───────── */
export function Plans({ params }: { params: { focus?: Paid } }) {
  const ui = usePlanUi();
  const s = useSettings();
  const cur = activeCurrency(ui);
  const current: PlanId = s.sub?.plan ?? 'free';
  const [pick, setPick] = useState<Paid>(params?.focus ?? (current === 'pro' ? 'plus' : 'plus'));
  const [open, setOpen] = useState<number | null>(0);
  const region = useMemo(() => regionName(detectRegion()), []);
  const sel = PLANS[pick];
  const total = planPrice(pick, ui.period, cur);
  const isCurrent = current === pick;

  const go = () => nav.sheet('subscribe', { plan: pick });

  return (
    <div className="page-scroll with-bar plans-page">
      <PageHeader title="BerreX Pro" sub="Choose the plan that fits you" />

      <section className="plans-hero">
        <AiOrb size={86} />
        <h2>Trade with more confidence</h2>
        <p>No ads, deeper analysis, smart signal alerts and a bigger learning library.</p>
        <i className="shine" />
      </section>

      {current !== 'free' && s.sub && (
        <section className="card your-plan">
          <span className="yp-ico"><Icon name="trophy" size={22} /></span>
          <div><b>You're on {PLANS[current as Paid].name}</b><small>{s.sub.period === 'yearly' ? 'Yearly' : 'Monthly'} · since {new Date(s.sub.since).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</small></div>
          <button className="pill-btn" onClick={() => nav.sheet('confirm', { action: 'cancelPlan', title: 'Cancel your plan?', text: 'You will lose your Pro features at the end of the period.', ok: 'Cancel plan', danger: true })}>Manage</button>
        </section>
      )}

      <Controls />
      {ui.local && ui.cur !== 'USD' && region && <p className="fine left">Showing {ui.cur} for {region}. Final price is confirmed at checkout.</p>}

      <div className="plan-cards">
        {(['pro', 'plus'] as Paid[]).map(id => {
          const p = PLANS[id];
          const on = pick === id;
          const main = planPrice(id, ui.period, cur);
          return (
            <button key={id} className={`plan-card ${id} ${on ? 'on' : ''}`} onClick={() => setPick(id)} aria-pressed={on}>
              {p.badge && <span className="plan-badge"><Icon name="flame" size={12} sw={2.6} /> {p.badge}</span>}
              <span className="plan-radio">{on && <Icon name="check" size={14} sw={3.6} />}</span>
              <div className="plan-head"><b>{p.name}</b><small>{p.tagline}</small></div>
              <div className="plan-price">
                <strong>{money(ui.period === 'yearly' ? perMonth(id, 'yearly', cur) : main, cur)}</strong><span>/ month</span>
              </div>
              {ui.period === 'yearly' ? <small className="plan-bill">Billed {money(main, cur)} yearly · save {yearlySavePct(id)}%</small> : <small className="plan-bill">Billed monthly</small>}
              {p.inherits && <div className="plan-inherit">{p.inherits}</div>}
              <ul className="benefits">
                {p.benefits.map(b => <li key={b.title}><span className="b-ico"><Icon name={b.icon} size={17} sw={2.2} /></span><span><b>{b.title}</b><small>{b.text}</small></span></li>)}
              </ul>
              {current === id && <span className="current-tag">Current plan</span>}
            </button>
          );
        })}
      </div>

      <SectionHead title="Compare plans" />
      <section className="card compare-table">
        <div className="ct-head"><span /><b>Free</b><b>Pro</b><b className="hl">Plus</b></div>
        {COMPARE.map(r => <CompareLine key={r.label} r={r} />)}
      </section>

      <SectionHead title="Questions" />
      <div className="faq">
        {FAQ.map((f, k) => (
          <div key={f.q} className={open === k ? 'faq-item open' : 'faq-item'}>
            <button onClick={() => setOpen(open === k ? null : k)} aria-expanded={open === k}><b>{f.q}</b><Icon name="chevD" size={18} sw={2.6} /></button>
            {open === k && <p>{f.a}</p>}
          </div>
        ))}
      </div>
      <p className="fine">Subscriptions renew until cancelled. Educational tools only, not investment advice.</p>

      <div className="action-bar single plan-bar">
        <button className="act ai" onClick={go} disabled={isCurrent}>
          <Icon name="sparkle" size={20} sw={2.4} />
          <span>{isCurrent ? 'Current plan' : `Subscribe to ${sel.name}`}<small>{money(total, cur)} {ui.period === 'yearly' ? 'per year' : 'per month'}</small></span>
        </button>
      </div>
    </div>
  );
}

function Cell({ v }: { v: boolean | string }) {
  if (v === true) return <span className="ct-yes"><Icon name="check" size={15} sw={3.4} /></span>;
  if (v === false) return <span className="ct-no">–</span>;
  return <small>{v}</small>;
}
function CompareLine({ r }: { r: CompareRow }) {
  return <div className="ct-row"><span>{r.label}</span><Cell v={r.free} /><Cell v={r.pro} /><div className="hl"><Cell v={r.plus} /></div></div>;
}

/* ───────── Checkout sheet ───────── */
const METHODS: { id: string; label: string; icon: IconName }[] = [
  { id: 'card', label: 'Card', icon: 'bank' }, { id: 'wallet', label: 'Apple / Google Pay', icon: 'wallet' }, { id: 'transfer', label: 'Bank transfer', icon: 'send' },
];
export function SubscribeSheet({ params, close }: { params: { plan: Paid }; close: () => void }) {
  const ui = usePlanUi();
  const cur = activeCurrency(ui);
  const p = PLANS[params.plan];
  const [method, setMethod] = useState('card');
  const [promo, setPromo] = useState('');
  const [disc, setDisc] = useState(0);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const price = planPrice(params.plan, ui.period, cur);
  const off = Math.round(price * disc * 100) / 100;
  const total = price - off;

  const applyPromo = async () => {
    const d = await validatePromo(promo.trim());
    if (d === null) { setDisc(0); toast.push({ title: 'Code not accepted', body: 'Check the code and try again.', tone: 'bad', icon: 'info' }); }
    else { setDisc(d); toast.push({ title: 'Code applied', tone: 'ok', icon: 'check' }); }
  };
  const pay = async () => {
    setBusy(true); setErr('');
    const r = await startCheckout({ plan: params.plan, period: ui.period, currency: cur, method, promo: promo.trim() || undefined });
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    settings.set({ sub: { plan: params.plan, period: ui.period, since: Date.now() } });
    nav.closeAllSheets();
    window.setTimeout(() => nav.sheet('success', { title: `Welcome to ${p.name}`, text: 'Your plan is active. Enjoy the full BerreX.', cta: 'Start exploring' }), 200);
  };

  return (
    <div className="sheet-body full">
      <SheetHead title="Checkout" sub={`${p.name} · ${ui.period === 'yearly' ? 'Yearly' : 'Monthly'}`} onClose={close} />
      <section className={`card co-plan ${params.plan}`}>
        <span className="co-ico"><Icon name={params.plan === 'plus' ? 'sparkle' : 'trophy'} size={24} /></span>
        <div><b>BerreX {p.name}</b><small>{p.tagline}</small></div>
        <strong>{money(price, cur)}</strong>
      </section>

      <Chips value={ui.period} onChange={(period: Period) => planUi.set({ period })} options={[{ id: 'monthly', label: 'Monthly' }, { id: 'yearly', label: `Yearly · save ${yearlySavePct(params.plan)}%` }]} />

      <h3 className="group-title">Pay with</h3>
      <div className="method-grid">{METHODS.map(m => <button key={m.id} className={method === m.id ? 'method on' : 'method'} onClick={() => setMethod(m.id)}><Icon name={m.icon} size={20} /><small>{m.label}</small></button>)}</div>

      <Field label="Promo code">
        <div className="promo-field"><input value={promo} onChange={e => setPromo(e.target.value.toUpperCase())} placeholder="Enter code" autoCapitalize="characters" /><button className="pill-btn dark" disabled={!promo.trim()} onClick={applyPromo}>Apply</button></div>
      </Field>

      <section className="card summary">
        <div><span>{p.name} ({ui.period})</span><b>{money(price, cur)}</b></div>
        {disc > 0 && <div><span>Discount</span><b className="up">−{money(off, cur)}</b></div>}
        <hr />
        <div className="total"><span>Total today</span><b>{money(total, cur)}</b></div>
        {cur !== 'USD' && <small className="fine left">≈ {money(PLANS[params.plan].usd[ui.period], 'USD')} · rate {RATES[cur] ? `1 USD = ${RATES[cur].rate} ${cur}` : ''}</small>}
      </section>

      <label className="check"><input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} /><i><Icon name="check" size={15} sw={3.4} /></i><span>I agree to the terms and understand my plan renews until cancelled.</span></label>
      {err && <div className="warn"><Icon name="info" size={16} /> {err}</div>}
      <div className="sticky-cta"><Button full size="lg" disabled={!agree || busy} onClick={pay} icon="lock">{busy ? 'Processing…' : `Subscribe · ${money(total, cur)}`}</Button></div>
    </div>
  );
}

/* ───────── Currency sheet ───────── */
export function CurrencySheet({ close }: { params: any; close: () => void }) {
  const ui = usePlanUi();
  const [q, setQ] = useState('');
  const term = q.trim().toLowerCase();
  const list = Object.entries(RATES).filter(([c, v]) => !term || c.toLowerCase().includes(term) || v.name.toLowerCase().includes(term));
  return (
    <div className="sheet-body full">
      <SheetHead title="Currency" sub="Prices are shown for reference" onClose={close} />
      <div className="search-box"><Icon name="search" size={19} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search currency" aria-label="Search currency" /></div>
      <div className="list card-list">
        {list.length ? list.map(([c, v]) => {
          const on = c === (ui.local ? ui.cur : 'USD');
          return (
            <button key={c} className={on ? 'set-row on' : 'set-row'} onClick={() => { planUi.set({ cur: c, local: true }); close(); }}>
              <span className="set-ico cur">{currencySymbol(c)}</span>
              <span className="set-text"><b>{c} · {v.name}</b><small>Pro from {money(perMonth('pro', 'yearly', c), c)} / month</small></span>
              {on && <Icon name="check" size={20} sw={3} />}
            </button>
          );
        }) : <Empty icon="search" title="No match" text="Try another search." />}
      </div>
    </div>
  );
}

/* ───────── Teasers used around the app ───────── */
export function UpgradeCard({ plan = 'plus', title, text, icon = 'sparkle' }: { plan?: Paid; title: string; text: string; icon?: IconName }) {
  const sub = settings.use().sub?.plan ?? 'free';
  if (sub === 'plus' || (sub === 'pro' && plan === 'pro')) return null;
  return (
    <button className="upgrade-card" onClick={() => nav.push('plans', { focus: plan })}>
      <span className="uc-ico"><Icon name={icon} size={22} /></span>
      <span><b>{title}</b><small>{text}</small></span>
      <span className="uc-tag">{PLANS[plan].name}</span>
    </button>
  );
}
export function PlanChip() {
  const p = settings.use().sub?.plan ?? 'free';
  if (p === 'free') return null;
  return <em className={`plan-chip ${p}`}>{PLANS[p].name.toUpperCase()}</em>;
}
