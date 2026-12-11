import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Chips, Empty, Field, PageHeader, SectionHead, Segmented } from '../ui/kit';
import { Icon, type IconName } from '../lib/icons';
import { AiOrb } from './Analyse';
import { SheetHead } from '../sheets/Sheets';
import { nav } from '../store/nav';
import { settings, useSettings } from '../store/settings';
import { toast } from '../store/toast';
import {
  COMPARE, CRYPTO_WALLETS, FAQ, GIFT_CARD_SHOP_URL, MAX_RECEIPT_MB, PLANS, RATES, activeCurrency, currentPlan, detectRegion, money, perMonth, planPrice, planUi, regionName, redeemGiftCard, shopReady, submitCryptoReceipt, usePlanUi, walletsReady, yearlySavePct,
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
  const current: PlanId = currentPlan();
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

      {s.pending && (
        <section className="card your-plan pending">
          <span className="yp-ico"><Icon name="clock" size={22} /></span>
          <div><b>Payment under review</b><small>{PLANS[s.pending.plan].name} · {s.pending.period === 'yearly' ? 'Yearly' : 'Monthly'} · sent {new Date(s.pending.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small></div>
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
const fmtCode = (v: string) => {
  const raw = v.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const hex = raw.replace(/^BRX/, '').replace(/[^A-F0-9]/g, '').slice(0, 24);
  const groups = hex.match(/.{1,8}/g) ?? [];
  return groups.length ? 'BRX-' + groups.join('-') : '';
};
const sizeLabel = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function SubscribeSheet({ params, close }: { params: { plan: Paid }; close: () => void }) {
  const ui = usePlanUi();
  const cur = activeCurrency(ui);
  const p = PLANS[params.plan];
  const [method, setMethod] = useState<'gift' | 'crypto'>('gift');
  const price = planPrice(params.plan, ui.period, cur);
  const usdPrice = p.usd[ui.period];
  const done = (title: string, text: string) => { nav.closeAllSheets(); window.setTimeout(() => nav.sheet('success', { title, text, cta: 'Done' }), 200); };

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
      <div className="method-grid two">
        <button className={method === 'gift' ? 'method on' : 'method'} onClick={() => setMethod('gift')}>
          <Icon name="gift" size={22} /><b>Gift card</b><small>Instant activation</small>
        </button>
        <button className={method === 'crypto' ? 'method on' : 'method'} onClick={() => setMethod('crypto')}>
          <Icon name="wallet" size={22} /><b>Crypto</b><small>Receipt reviewed</small>
        </button>
      </div>

      {method === 'gift'
        ? <GiftCardPay plan={params.plan} price={price} cur={cur} usd={usdPrice} onDone={done} />
        : <CryptoPay plan={params.plan} price={price} cur={cur} usd={usdPrice} onDone={done} />}
    </div>
  );
}

function Steps({ items }: { items: string[] }) {
  return <ol className="co-steps">{items.map((t, k) => <li key={t}><i>{k + 1}</i><span>{t}</span></li>)}</ol>;
}

function GiftCardPay({ plan, price, cur, usd, onDone }: { plan: Paid; price: number; cur: string; usd: number; onDone: (t: string, x: string) => void }) {
  const ui = usePlanUi();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ready = shopReady();
  const redeem = async () => {
    setBusy(true); setErr('');
    const r = await redeemGiftCard({ code, plan, period: ui.period });
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    if (!r.subscription) { setErr('The server did not return an active subscription.'); return; }
    settings.set({ sub: r.subscription, pending: undefined });
    const expiry = new Date(r.subscription.expiresAt || Date.now()).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    onDone(`Welcome to ${PLANS[plan].name}`, `Your B Giftcard was redeemed. Your plan is active until ${expiry}.`);
  };
  return (
    <div className="pay-block">
      <Steps items={['Buy a B Giftcard from Game4Gambia', 'Copy the code from your order receipt', 'Enter it below to activate']} />
      <a className={`shop-link ${ready ? '' : 'soon'}`} href={GIFT_CARD_SHOP_URL} target="_blank" rel="noopener noreferrer">
        <span className="uc-ico"><Icon name="gift" size={22} /></span>
        <span><b>Game4Gambia Giftcard shop</b><small>Choose a card for {money(price, cur)} or more</small></span>
        <Icon name="ext" size={18} sw={2.4} />
      </a>
      <Field label="Gift card code">
        <div className="code-field">
          <input value={code} onChange={e => setCode(fmtCode(e.target.value))} placeholder="BRX-XXXXXXXX-XXXXXXXX-XXXXXXXX" inputMode="text" autoCapitalize="characters" autoComplete="off" spellCheck={false} aria-label="Gift card code" />
          {code && <button className="icon-btn" onClick={() => setCode('')} aria-label="Clear code"><Icon name="x" size={16} sw={2.6} /></button>}
        </div>
      </Field>
      {err && <div className="warn"><Icon name="info" size={16} /> {err}</div>}
      <div className="sticky-cta"><Button full size="lg" icon="lock" disabled={code.replace(/[^A-Z0-9]/g, '').replace(/^BRX/, '').length !== 24 || busy} onClick={redeem}>{busy ? 'Checking code…' : 'Redeem and activate'}</Button></div>
    </div>
  );
}

function CryptoPay({ plan, price, cur, usd, onDone }: { plan: Paid; price: number; cur: string; usd: number; onDone: (t: string, x: string) => void }) {
  const ui = usePlanUi();
  const [wid, setWid] = useState(CRYPTO_WALLETS[0].id);
  const w = CRYPTO_WALLETS.find(x => x.id === wid)!;
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [big, setBig] = useState(false);
  const [hash, setHash] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) { setErr('Please choose an image (screenshot or photo of the receipt).'); return; }
    if (f.size > MAX_RECEIPT_MB * 1048576) { setErr(`That image is over ${MAX_RECEIPT_MB} MB. Choose a smaller one.`); return; }
    setErr(''); setFile(f); setBig(false); setUrl(old => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(f); });
  };
  const clear = () => { setFile(null); setUrl(''); setBig(false); if (input.current) input.current.value = ''; };
  const copy = (text: string, what: string) => { navigator.clipboard?.writeText(text).then(() => toast.push({ title: `${what} copied`, tone: 'ok', icon: 'copy' }), () => toast.push({ title: 'Copy not available', tone: 'bad', icon: 'info' })); };
  const submit = async () => {
    if (!file) return;
    setBusy(true); setErr('');
    const r = await submitCryptoReceipt({ plan, period: ui.period, walletId: wid, txHash: hash.trim() || undefined, receipt: file, currency: cur });
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    settings.set({ pending: { plan, period: ui.period, at: Date.now(), method: 'crypto' } });
    onDone('Receipt received', 'We will activate your plan as soon as the payment is verified.');
  };
  const coins = [...new Set(CRYPTO_WALLETS.map(x => x.coin))];

  return (
    <div className="pay-block">
      <Steps items={['Send the payment to the wallet below', 'Upload a screenshot of the receipt', 'Submit it for review']} />
      {!walletsReady() && <div className="notice"><Icon name="info" size={16} /> Wallet addresses are not set up yet.</div>}

      <h3 className="group-title">Choose coin and network</h3>
      <div className="wallet-pick">
        {CRYPTO_WALLETS.map(x => <button key={x.id} className={x.id === wid ? 'wp on' : 'wp'} onClick={() => setWid(x.id)}><b>{x.coin}</b><small>{x.network}</small></button>)}
      </div>

      <section className="card wallet-card">
        <div className="wc-top"><span className="coin-dot">{w.coin.slice(0, 1)}</span><div><b>{w.coin}</b><small>{w.network}</small></div></div>
        <small className="wc-label">Wallet address</small>
        <button className="addr" onClick={() => copy(w.address, 'Address')} aria-label="Copy wallet address"><code>{w.address}</code><Icon name="copy" size={18} sw={2.2} /></button>
        {w.memo && <><small className="wc-label">Memo / tag</small><button className="addr" onClick={() => copy(w.memo!, 'Memo')}><code>{w.memo}</code><Icon name="copy" size={18} sw={2.2} /></button></>}
        <div className="wc-amount"><span>Amount to send</span><b>{money(price, cur)}{cur !== 'USD' ? ` · ${money(usd, 'USD')}` : ''}</b></div>
        <p className="wc-warn"><Icon name="shield" size={15} /><span>Send {coins.length > 1 ? 'the equivalent of ' : ''}{money(usd, 'USD')} in {w.coin} on <b>{w.network}</b> only. Other networks can lose your funds.</span></p>
      </section>

      <h3 className="group-title">Payment receipt</h3>
      <input ref={input} type="file" accept="image/*" hidden onChange={e => pick(e.target.files?.[0])} />
      {file && url ? (
        <section className={`card receipt ${big ? 'big' : ''}`}>
          <button className="rc-img" onClick={() => setBig(v => !v)} aria-label={big ? 'Shrink preview' : 'Enlarge preview'}><img src={url} alt="Receipt preview" /><span className="rc-zoom"><Icon name={big ? 'minus' : 'plus'} size={14} sw={3} /></span></button>
          <div className="rc-meta"><div><b>{file.name}</b><small>{sizeLabel(file.size)} · ready to submit</small></div>
            <button className="pill-btn" onClick={() => input.current?.click()}>Replace</button>
            <button className="circle-btn sm" onClick={clear} aria-label="Remove receipt"><Icon name="trash" size={16} /></button></div>
        </section>
      ) : (
        <button className="drop" onClick={() => input.current?.click()}><span className="uc-ico"><Icon name="plus" size={22} sw={2.6} /></span><b>Upload receipt screenshot</b><small>PNG or JPG, up to {MAX_RECEIPT_MB} MB. You can preview it before submitting.</small></button>
      )}
      <Field label="Transaction ID (optional)" hint="Helps us verify faster"><input className="plain-input" value={hash} onChange={e => setHash(e.target.value)} placeholder="Paste the transaction hash" autoComplete="off" spellCheck={false} /></Field>

      <label className="check"><input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} /><i><Icon name="check" size={15} sw={3.4} /></i><span>I have sent the payment and understand my plan activates after it is verified.</span></label>
      {err && <div className="warn"><Icon name="info" size={16} /> {err}</div>}
      <div className="sticky-cta"><Button full size="lg" icon="send" disabled={!file || !agree || busy} onClick={submit}>{busy ? 'Uploading…' : 'Submit for review'}</Button></div>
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
  settings.use();
  const sub = currentPlan();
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
  settings.use();
  const p = currentPlan();
  if (p === 'free') return null;
  return <em className={`plan-chip ${p}`}>{PLANS[p].name.toUpperCase()}</em>;
}
