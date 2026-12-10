import type { Quote } from './market';
import { BY_SYM } from './instruments';
import { fmtPrice } from './market';

export type Story = { id: string; sym: string; tag: string; title: string; body: string; impact: 'High' | 'Medium' | 'Low'; mins: number; read: number };

/** Headlines are generated from the live simulated feed, so they always match what you see on screen. */
export function stories(quotes: Record<string, Quote>): Story[] {
  const all = Object.values(quotes);
  const sorted = [...all].sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  const out: Story[] = [];
  sorted.slice(0, 7).forEach((q, k) => {
    const i = BY_SYM[q.sym];
    const up = q.change >= 0;
    const mag = Math.abs(q.change);
    const verb = mag > 2 ? (up ? 'surges' : 'tumbles') : mag > 0.8 ? (up ? 'climbs' : 'slides') : up ? 'edges higher' : 'drifts lower';
    out.push({
      id: `mv-${q.sym}`, sym: q.sym, tag: i.cat === 'crypto' ? 'Crypto' : i.cat === 'stocks' ? 'Equities' : i.cat === 'metals' ? 'Metals' : 'FX',
      title: `${i.name} ${verb} ${mag.toFixed(2)}% as ${up ? 'buyers' : 'sellers'} take control`,
      body: `${q.sym} is trading at ${fmtPrice(q.sym, q.price)}, ${up ? 'up' : 'down'} ${mag.toFixed(2)}% against the session open. The 24h range so far is ${fmtPrice(q.sym, q.low24)} to ${fmtPrice(q.sym, q.high24)}. Traders are watching whether the move holds above the session midpoint at ${fmtPrice(q.sym, (q.high24 + q.low24) / 2)}.\n\nShort-term momentum ${up ? 'favours buyers' : 'favours sellers'}, but moves of this size often retrace, so size positions with the day's range in mind.`,
      impact: mag > 1.5 ? 'High' : mag > 0.6 ? 'Medium' : 'Low', mins: 4 + k * 11, read: 2,
    });
  });
  const up = all.filter(q => q.change >= 0).length;
  out.splice(2, 0, {
    id: 'breadth', sym: 'EUR/USD', tag: 'Market pulse', title: `Breadth check: ${up} of ${all.length} markets are green`,
    body: `${up > all.length / 2 ? 'Risk appetite is leaning positive' : 'The tape is leaning cautious'} across forex, crypto, metals and stocks. Strongest mover: ${sorted[0].sym} (${sorted[0].change >= 0 ? '+' : ''}${sorted[0].change.toFixed(2)}%). Broad participation tends to make trends more durable than single-asset spikes.`,
    impact: 'Medium', mins: 18, read: 1,
  });
  return out;
}

export type CalEvent = { id: string; title: string; ccy: string; impact: 'High' | 'Medium' | 'Low'; ts: number };
const TEMPLATES: [string, string, 'High' | 'Medium' | 'Low', number][] = [
  ['US Nonfarm Payrolls', 'USD', 'High', 13.5], ['ECB Rate Decision', 'EUR', 'High', 13.25], ['US CPI (YoY)', 'USD', 'High', 13.5],
  ['UK GDP (MoM)', 'GBP', 'Medium', 7], ['BoJ Policy Outlook', 'JPY', 'High', 3], ['RBA Statement', 'AUD', 'Medium', 3.5],
  ['Canada Employment Change', 'CAD', 'High', 13.5], ['Eurozone Flash PMI', 'EUR', 'Medium', 9], ['US Retail Sales', 'USD', 'Medium', 13.5],
  ['SNB Chair Speaks', 'CHF', 'Low', 8], ['FOMC Minutes', 'USD', 'High', 19], ['RBNZ Rate Statement', 'NZD', 'High', 2], ['US Jobless Claims', 'USD', 'Low', 13.5],
  ['German ZEW Sentiment', 'EUR', 'Medium', 10],
];
/** An illustrative recurring schedule anchored to today. Not an official calendar. */
export function calendar(): CalEvent[] {
  const now = new Date();
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const out: CalEvent[] = [];
  TEMPLATES.forEach(([title, ccy, impact, hr], k) => {
    const day = Math.floor(k / 2.2);
    out.push({ id: `ev${k}`, title, ccy, impact, ts: base + day * 86400000 + hr * 3600000 });
  });
  return out.filter(e => e.ts > Date.now() - 3 * 3600000).sort((a, b) => a.ts - b.ts);
}

export type Lesson = { id: string; title: string; blurb: string; icon: 'globe' | 'target' | 'layers' | 'bolt' | 'shield' | 'candle' | 'flame' | 'book'; mins: number; sections: { h: string; p: string }[]; quiz: { q: string; options: string[]; answer: number; why: string }[] };
export const LESSONS: Lesson[] = [
  {
    id: 'forex101', title: 'How forex works', blurb: 'Pairs, quotes and who trades what.', icon: 'globe', mins: 3,
    sections: [
      { h: 'Currencies trade in pairs', p: 'In EUR/USD the first currency (base) is priced in the second (quote). A quote of 1.1750 means 1 euro costs 1.1750 US dollars.' },
      { h: 'Bid and ask', p: 'You buy at the ask and sell at the bid. The gap between them is the spread, which is the main cost of trading most pairs.' },
      { h: 'Why it moves', p: 'Interest-rate expectations, inflation, growth data and risk sentiment shift demand for a currency. Calendars show when scheduled catalysts land.' },
    ],
    quiz: [{ q: 'In GBP/USD, which currency is the base?', options: ['USD', 'GBP', 'Both', 'Neither'], answer: 1, why: 'The first currency in the pair is always the base.' }],
  },
  {
    id: 'pips', title: 'Pips, lots and size', blurb: 'Measure moves and position size.', icon: 'target', mins: 4,
    sections: [
      { h: 'What is a pip?', p: 'A pip is the standard unit of price movement: 0.0001 for most pairs and 0.01 for pairs quoted in yen.' },
      { h: 'Lots', p: 'A standard lot is 100,000 units of the base currency, a mini lot 10,000 and a micro lot 1,000. On EUR/USD, one pip on a standard lot is about $10.' },
      { h: 'Sizing', p: 'Choose size from your stop distance and the amount you are willing to lose, not the other way round. The Risk Calculator does the maths.' },
    ],
    quiz: [{ q: 'About how much is one pip on 1 standard lot of EUR/USD?', options: ['$0.10', '$1', '$10', '$100'], answer: 2, why: '100,000 units × 0.0001 = $10 per pip.' }],
  },
  {
    id: 'leverage', title: 'Leverage & margin', blurb: 'Borrowed exposure cuts both ways.', icon: 'layers', mins: 4,
    sections: [
      { h: 'Leverage', p: 'At 1:100 leverage a $1,000 deposit controls up to $100,000 of exposure. Profits and losses scale with the full position, not just your deposit.' },
      { h: 'Margin', p: 'Margin is the collateral held for open trades. Free margin is what remains for new ones. If equity falls too far below used margin you get a margin call.' },
      { h: 'Rule of thumb', p: 'Lower effective leverage is the quickest way to survive losing streaks. Most pros use a fraction of what is available.' },
    ],
    quiz: [{ q: 'What happens to losses when you use more leverage?', options: ['They shrink', 'They stay the same', 'They scale with position size', 'They are capped'], answer: 2, why: 'Losses are based on the full position size.' }],
  },
  {
    id: 'orders', title: 'Order types', blurb: 'Market, limit and stop orders.', icon: 'bolt', mins: 3,
    sections: [
      { h: 'Market', p: 'Executes immediately at the best available price. Fast, but you accept the current spread.' },
      { h: 'Limit', p: 'Waits for a better price: buy below the market or sell above it.' },
      { h: 'Stop', p: 'Triggers when price breaks through a level: buy above or sell below the market. Used for breakouts and protective exits.' },
    ],
    quiz: [{ q: 'Which order buys only if price rises above a level?', options: ['Buy limit', 'Buy stop', 'Sell stop', 'Market'], answer: 1, why: 'A buy stop sits above market and triggers on a breakout.' }],
  },
  {
    id: 'risk', title: 'Stop loss & take profit', blurb: 'Plan the exit before the entry.', icon: 'shield', mins: 4,
    sections: [
      { h: 'Stop loss', p: 'A stop closes the trade at a predefined loss. Place it where your idea is proven wrong, not at a random distance.' },
      { h: 'Take profit', p: 'A target locks in gains. Compare the distance to target with the distance to stop: that ratio is your risk-to-reward.' },
      { h: 'The 1% habit', p: 'Many traders risk 0.5 to 2% of equity per trade so no single loss does serious damage.' },
    ],
    quiz: [{ q: 'A 20-pip stop with a 60-pip target gives a risk-to-reward of…', options: ['1:1', '1:2', '1:3', '3:1'], answer: 2, why: '60 ÷ 20 = 3, written 1:3.' }],
  },
  {
    id: 'candles', title: 'Reading candlesticks', blurb: 'Open, high, low, close at a glance.', icon: 'candle', mins: 3,
    sections: [
      { h: 'Anatomy', p: 'The body spans open to close; thin wicks show the high and low. Green bodies closed higher than they opened, red lower.' },
      { h: 'Context', p: 'Long wicks show rejection, tiny bodies show indecision and large bodies show conviction. Always read candles against the surrounding trend.' },
    ],
    quiz: [{ q: 'A long upper wick usually suggests…', options: ['Buyers were rejected at highs', 'A guaranteed reversal', 'No trading happened', 'Wide spreads'], answer: 0, why: 'Price pushed higher but sellers pushed it back down.' }],
  },
  {
    id: 'mind', title: 'Trading psychology', blurb: 'Discipline beats prediction.', icon: 'flame', mins: 3,
    sections: [
      { h: 'Common traps', p: 'Revenge trading, moving stops, oversizing after wins and chasing candles are the classic ways accounts shrink.' },
      { h: 'Process', p: 'Write a plan, journal every trade and review weekly. The demo account is a safe place to build the habit.' },
    ],
    quiz: [{ q: 'Which habit protects an account best?', options: ['Doubling after a loss', 'Moving the stop further away', 'Pre-planned risk per trade', 'Trading every news spike'], answer: 2, why: 'Fixed, pre-planned risk keeps single losses small.' }],
  },
];

export const TIPS = [
  { icon: 'rocket', title: 'Practice before you play', text: 'The Demo Arena gives you $10,000 of virtual funds and the same order types as a real platform. Build a plan there first.', cta: 'Open Demo Arena', go: 'demo' },
  { icon: 'bell', title: 'Never stare at charts', text: 'Set a price alert and let BerreX tap your shoulder when a level is hit.', cta: 'Create alert', go: 'alert' },
  { icon: 'book', title: 'Learn in 3 minutes', text: 'Short lessons with quick quizzes cover pips, leverage, order types and risk.', cta: 'Start learning', go: 'learn' },
  { icon: 'calc', title: 'Size trades with maths', text: 'The risk calculator turns a stop distance and a % risk into an exact position size.', cta: 'Open calculator', go: 'risk' },
] as const;
