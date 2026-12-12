import { settings } from '../store/settings';
import { auth } from '../store/auth';
import { getAccessToken } from './auth';
import { createStore } from '../store/create';
import type { IconName } from '../lib/icons';

/* ─────────────────────────────────────────────────────────────
   SUBSCRIPTION · data + integration seams
   • PLANS holds every price and every line of marketing copy. Edit freely.
   • startCheckout / cancelSubscription / validatePromo are the backend seams.
   • Local-currency prices are derived from USD with RATES. Replace RATES
     (or call setRates() with live data) or return your own regional prices.
   ───────────────────────────────────────────────────────────── */

export type PlanId = 'free' | 'pro' | 'plus';
export const DAILY_AI_LIMITS: Record<PlanId, number> = { free: 5, pro: 20, plus: 50 };
export type Period = 'monthly' | 'yearly';
export type Benefit = { icon: IconName; title: string; text: string };
export type PlanDef = {
  id: PlanId; name: string; tagline: string; badge?: string;
  /** USD list price. Yearly is the total billed per year. */
  usd: { monthly: number; yearly: number };
  inherits?: string;
  benefits: Benefit[];
};

export const PLANS: Record<Exclude<PlanId, 'free'>, PlanDef> = {
  pro: {
    id: 'pro', name: 'Pro', tagline: 'A cleaner app with more to learn',
    usd: { monthly: 4.99, yearly: 39.99 },
    benefits: [
      { icon: 'eyeOff', title: 'No ads', text: 'A clean, distraction-free app everywhere.' },
      { icon: 'book', title: 'Full learning library', text: 'Extra lessons, quizzes and strategy guides.' },
      { icon: 'bell', title: 'Unlimited price alerts', text: 'Watch as many levels as you like.' },
      { icon: 'shield', title: 'Priority support', text: 'Faster answers when you need help.' },
    ],
  },
  plus: {
    id: 'plus', name: 'Pro Plus', tagline: 'Everything, plus smarter signals', badge: 'Most popular',
    usd: { monthly: 9.99, yearly: 79.99 },
    inherits: 'Everything in Pro, plus',
    benefits: [
      { icon: 'sparkle', title: 'Deeper AI analysis', text: 'Longer breakdowns with more factors and scenarios.' },
      { icon: 'bolt', title: 'High-strength signal alerts', text: 'Automatic notifications when a strong setup appears.' },
      { icon: 'trophy', title: 'Early access', text: 'Try new tools and features before everyone else.' },
      { icon: 'target', title: 'Advanced learning paths', text: 'Guided courses from basics to advanced.' },
    ],
  },
};

export type CompareRow = { label: string; free: boolean | string; pro: boolean | string; plus: boolean | string };
export const COMPARE: CompareRow[] = [
  { label: 'Live markets and charts', free: true, pro: true, plus: true },
  { label: 'Demo Arena', free: true, pro: true, plus: true },
  { label: 'AI Analyse', free: 'Standard', pro: 'Standard', plus: 'Deeper' },
  { label: 'AI analyses per day', free: '5', pro: '20', plus: '50' },
  { label: 'Ads', free: 'Shown', pro: 'None', plus: 'None' },
  { label: 'Price alerts', free: 'Limited', pro: 'Unlimited', plus: 'Unlimited' },
  { label: 'Learning library', free: 'Basics', pro: 'Full', plus: 'Full + paths' },
  { label: 'High-strength signal alerts', free: false, pro: false, plus: true },
  { label: 'Early access', free: false, pro: false, plus: true },
  { label: 'Cloud workspace sync', free: false, pro: false, plus: true },
  { label: 'Support', free: 'Standard', pro: 'Priority', plus: 'Priority' },
];

export const FAQ: { q: string; a: string }[] = [
  { q: 'How does billing work?', a: 'Choose monthly or yearly. You see the exact price and total before you confirm.' },
  { q: 'Can I switch or cancel?', a: 'Yes. Open this screen any time to change your plan or cancel.' },
  { q: 'Why do prices show in my currency?', a: 'We show your local currency for reference. The final amount is confirmed at checkout.' },
  { q: 'How do I pay?', a: 'Buy a B Giftcard from Game4Gambia, then enter its code here for instant activation.' },
];

/* ───── currency ───── */
export const RATES: Record<string, { rate: number; name: string }> = {
  USD: { rate: 1, name: 'US Dollar' },
  EUR: { rate: 0.92, name: 'Euro' }, GBP: { rate: 0.79, name: 'British Pound' }, CHF: { rate: 0.88, name: 'Swiss Franc' },
  NGN: { rate: 1550, name: 'Nigerian Naira' }, GHS: { rate: 15, name: 'Ghanaian Cedi' }, KES: { rate: 129, name: 'Kenyan Shilling' },
  ZAR: { rate: 18, name: 'South African Rand' }, EGP: { rate: 49, name: 'Egyptian Pound' }, MAD: { rate: 10, name: 'Moroccan Dirham' },
  TZS: { rate: 2600, name: 'Tanzanian Shilling' }, UGX: { rate: 3700, name: 'Ugandan Shilling' },
  INR: { rate: 84, name: 'Indian Rupee' }, PKR: { rate: 280, name: 'Pakistani Rupee' }, BDT: { rate: 120, name: 'Bangladeshi Taka' },
  PHP: { rate: 57, name: 'Philippine Peso' }, IDR: { rate: 16000, name: 'Indonesian Rupiah' }, MYR: { rate: 4.5, name: 'Malaysian Ringgit' },
  SGD: { rate: 1.34, name: 'Singapore Dollar' }, THB: { rate: 35, name: 'Thai Baht' }, VND: { rate: 25000, name: 'Vietnamese Dong' },
  AED: { rate: 3.67, name: 'UAE Dirham' }, SAR: { rate: 3.75, name: 'Saudi Riyal' }, TRY: { rate: 34, name: 'Turkish Lira' },
  BRL: { rate: 5.5, name: 'Brazilian Real' }, MXN: { rate: 19, name: 'Mexican Peso' }, CAD: { rate: 1.38, name: 'Canadian Dollar' },
  AUD: { rate: 1.52, name: 'Australian Dollar' }, NZD: { rate: 1.65, name: 'New Zealand Dollar' }, JPY: { rate: 150, name: 'Japanese Yen' },
  KRW: { rate: 1350, name: 'South Korean Won' }, CNY: { rate: 7.2, name: 'Chinese Yuan' }, HKD: { rate: 7.8, name: 'Hong Kong Dollar' },
  SEK: { rate: 10.5, name: 'Swedish Krona' }, NOK: { rate: 10.8, name: 'Norwegian Krone' }, DKK: { rate: 6.9, name: 'Danish Krone' }, PLN: { rate: 4, name: 'Polish Zloty' },
};
/** Replace the rate table with live data from your backend. */
export function setRates(next: Record<string, number>) { Object.entries(next).forEach(([k, v]) => { if (RATES[k]) RATES[k].rate = v; }); planUi.set({}); }

const REGION_CUR: Record<string, string> = {
  US: 'USD', EC: 'USD', PR: 'USD', GB: 'GBP', CH: 'CHF', DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', IE: 'EUR', PT: 'EUR', BE: 'EUR', AT: 'EUR', FI: 'EUR', GR: 'EUR',
  NG: 'NGN', GH: 'GHS', KE: 'KES', ZA: 'ZAR', EG: 'EGP', MA: 'MAD', TZ: 'TZS', UG: 'UGX', IN: 'INR', PK: 'PKR', BD: 'BDT', PH: 'PHP', ID: 'IDR', MY: 'MYR', SG: 'SGD', TH: 'THB', VN: 'VND',
  AE: 'AED', SA: 'SAR', TR: 'TRY', BR: 'BRL', MX: 'MXN', CA: 'CAD', AU: 'AUD', NZ: 'NZD', JP: 'JPY', KR: 'KRW', CN: 'CNY', HK: 'HKD', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN',
};
const TZ_REGION: Record<string, string> = {
  'Africa/Lagos': 'NG', 'Africa/Accra': 'GH', 'Africa/Nairobi': 'KE', 'Africa/Johannesburg': 'ZA', 'Africa/Cairo': 'EG', 'Africa/Casablanca': 'MA', 'Africa/Dar_es_Salaam': 'TZ', 'Africa/Kampala': 'UG',
  'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Karachi': 'PK', 'Asia/Dhaka': 'BD', 'Asia/Manila': 'PH', 'Asia/Jakarta': 'ID', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Singapore': 'SG', 'Asia/Bangkok': 'TH', 'Asia/Ho_Chi_Minh': 'VN',
  'Asia/Dubai': 'AE', 'Asia/Riyadh': 'SA', 'Europe/Istanbul': 'TR', 'America/Sao_Paulo': 'BR', 'America/Mexico_City': 'MX', 'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'Australia/Sydney': 'AU', 'Pacific/Auckland': 'NZ',
  'Asia/Tokyo': 'JP', 'Asia/Seoul': 'KR', 'Asia/Shanghai': 'CN', 'Asia/Hong_Kong': 'HK', 'Europe/London': 'GB', 'Europe/Paris': 'FR', 'Europe/Berlin': 'DE', 'America/New_York': 'US', 'America/Chicago': 'US', 'America/Los_Angeles': 'US',
};
export function detectRegion(): string | null {
  try {
    for (const l of navigator.languages ?? [navigator.language]) { const r = new Intl.Locale(l).region; if (r) return r; }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; if (tz && TZ_REGION[tz]) return TZ_REGION[tz];
  } catch { /* ignore */ }
  return null;
}
export const regionName = (r: string | null) => { try { return r ? new Intl.DisplayNames(undefined, { type: 'region' }).of(r) ?? r : ''; } catch { return r ?? ''; } };
export function detectCurrency(): string { const r = detectRegion(); const c = r ? REGION_CUR[r] : undefined; return c && RATES[c] ? c : 'USD'; }

export type PlanUi = { period: Period; cur: string; local: boolean };
export const planUi = createStore<PlanUi>('planui', { period: 'yearly', cur: detectCurrency(), local: true });
export const usePlanUi = () => planUi.use();

/** the currency to price in right now */
export const activeCurrency = (ui: PlanUi) => (ui.local ? ui.cur : 'USD');

function nice(n: number) {
  if (n >= 10000) return Math.round(n / 500) * 500;
  if (n >= 1000) return Math.round(n / 50) * 50;
  if (n >= 100) return Math.round(n / 5) * 5;
  if (n >= 10) return Math.round(n) - 0.01;
  return Math.round(n * 100) / 100;
}
export function priceIn(usd: number, cur: string): number {
  if (cur === 'USD') return usd;
  const r = RATES[cur]?.rate ?? 1; return nice(usd * r);
}
export function money(n: number, cur: string) {
  const dec = n >= 100 || ['JPY', 'KRW', 'VND', 'IDR', 'UGX', 'TZS'].includes(cur) ? 0 : 2;
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, minimumFractionDigits: n % 1 === 0 ? 0 : dec, maximumFractionDigits: dec }).format(n); } catch { return `${cur} ${n.toFixed(dec)}`; }
}
export const planPrice = (id: Exclude<PlanId, 'free'>, p: Period, cur: string) => priceIn(PLANS[id].usd[p], cur);
export const yearlySavePct = (id: Exclude<PlanId, 'free'>) => Math.round((1 - PLANS[id].usd.yearly / (PLANS[id].usd.monthly * 12)) * 100);
export const perMonth = (id: Exclude<PlanId, 'free'>, p: Period, cur: string) => (p === 'yearly' ? priceIn(PLANS[id].usd.yearly / 12, cur) : planPrice(id, 'monthly', cur));

/* ───── current subscription ───── */
export type Sub = { plan: PlanId; period: Period; since: number; expiresAt?: number; source?: 'giftcard' };
export const currentPlan = (): PlanId => {
  const sub = settings.get().sub;
  return sub?.expiresAt && sub.expiresAt <= Date.now() ? 'free' : sub?.plan ?? 'free';
};
export const usePlan = (): PlanId => {
  const sub = settings.use().sub;
  return sub?.expiresAt && sub.expiresAt <= Date.now() ? 'free' : sub?.plan ?? 'free';
};
export type Pending = { plan: Exclude<PlanId, 'free'>; period: Period; at: number; method: 'crypto' };

/* ───── payment config (admin provides these) ───── */
/** The B Giftcard is sold through Game4Gambia's existing paid checkout. */
export const GIFT_CARD_SHOP_URL = 'https://game4gambia.pages.dev/#/games/berrex';
// BerreX Worker validates the dedicated BerreX session, then forwards to the
// existing Game4Gambia B Giftcard issuer. The browser never calls G4G directly.
const BERREX_GIFTCARD_ENDPOINT = 'https://berrex-ai.squashberrypay.workers.dev/giftcard';

export function getInstallationId(): string {
  const saved = settings.get().installationId;
  if (saved && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved)) return saved;
  const id = typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : (() => {
        const b = crypto.getRandomValues(new Uint8Array(16));
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
        return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
      })();
  settings.set({ installationId: id });
  return id;
}

async function giftCardRequest(body: Record<string, unknown>) {
  const accessToken = await getAccessToken();
  const response = await fetch(BERREX_GIFTCARD_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) {
    throw new Error(String(result?.message || result?.error || 'Gift-card service is unavailable.'));
  }
  return result;
}

export async function syncGiftCardSubscription(): Promise<void> {
  if (!auth.user()) return;
  try {
    const result = await giftCardRequest({ action: 'status' });
    const remote = result.subscription;
    const local = settings.get().sub;
    if (remote && ['pro', 'plus'].includes(remote.plan) && ['monthly', 'yearly'].includes(remote.period)) {
      settings.set({
        sub: {
          plan: remote.plan,
          period: remote.period,
          since: Number(remote.startsAt),
          expiresAt: Number(remote.expiresAt),
          source: 'giftcard',
        },
        pending: undefined,
      });
    } else if (local?.source === 'giftcard') {
      settings.set({ sub: undefined });
    }
  } catch {
    // Keep the last verified local entitlement during a temporary connection failure.
    // currentPlan() still stops using an entitlement at its stored expiry.
  }
}
export type Wallet = { id: string; coin: string; network: string; address: string; memo?: string };
/** Admin: replace these placeholders with real wallet addresses. */
export const CRYPTO_WALLETS: Wallet[] = [
  { id: 'usdt-trc20', coin: 'USDT', network: 'TRON (TRC20)', address: 'ADMIN_WALLET_ADDRESS' },
  { id: 'usdt-bep20', coin: 'USDT', network: 'BNB Smart Chain (BEP20)', address: 'ADMIN_WALLET_ADDRESS' },
  { id: 'btc', coin: 'BTC', network: 'Bitcoin', address: 'ADMIN_WALLET_ADDRESS' },
  { id: 'eth', coin: 'ETH', network: 'Ethereum (ERC20)', address: 'ADMIN_WALLET_ADDRESS' },
];
export const walletsReady = () => CRYPTO_WALLETS.every(w => !w.address.startsWith('ADMIN_'));
export const shopReady = () => !GIFT_CARD_SHOP_URL.includes('admin-will-provide-url');
export const MAX_RECEIPT_MB = 5;

/* ───── backend seams ───── */
/** Set true only to preview the success flows locally. It grants nothing real. */
export const PREVIEW_CHECKOUT = false;
export type Outcome = { ok: true; subscription?: Sub } | { ok: false; error: string };
export type PaidPlan = Exclude<PlanId, 'free'>;

/** Redeem a B Giftcard against the Game4Gambia server; the server is authoritative. */
export async function redeemGiftCard(req: { code: string; plan: PaidPlan; period: Period }): Promise<Outcome> {
  if (!auth.user()) return { ok: false, error: 'Sign in to your BerreX account before redeeming a B Giftcard.' };
  try {
    const result = await giftCardRequest({
      action: 'redeem',
      code: req.code,
      plan: req.plan,
      period: req.period,
    });
    const remote = result.subscription;
    if (!remote || remote.plan !== req.plan || remote.period !== req.period
        || !Number.isFinite(Number(remote.expiresAt)) || Number(remote.expiresAt) <= Date.now()) {
      return { ok: false, error: 'The server did not return a valid active subscription.' };
    }
    return {
      ok: true,
      subscription: {
        plan: remote.plan,
        period: remote.period,
        since: Number(remote.startsAt),
        expiresAt: Number(remote.expiresAt),
        source: 'giftcard',
      },
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Gift-card redemption failed.' };
  }
}
/** Crypto: upload the payment receipt for admin review. The plan activates after approval. */
export async function submitCryptoReceipt(req: { plan: PaidPlan; period: Period; walletId: string; txHash?: string; receipt: File; currency: string }): Promise<Outcome> {
  // TODO: upload req.receipt (multipart) with the other fields to your backend for admin review.
  void req;
  if (!PREVIEW_CHECKOUT) return { ok: false, error: 'Receipt upload is not connected yet.' };
  await new Promise(r => setTimeout(r, 1500));
  return { ok: true };
}
export async function cancelSubscription(): Promise<Outcome> {
  // TODO: call your backend to cancel / schedule cancellation.
  if (!PREVIEW_CHECKOUT) return { ok: false, error: 'Plan management is not connected yet.' };
  return { ok: true };
}
