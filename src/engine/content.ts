import { INSTRUMENTS } from './instruments';
import type { Quote } from './market';
import { liveContent } from './live';

export type Story = {
  id: string;
  sym: string;
  tag: string;
  title: string;
  body: string;
  impact: 'High' | 'Medium' | 'Low';
  mins: number;
  read: number;
  source?: string;
  url?: string;
};

/** Maps the provider's actual headlines into the existing story model used by the current screens. */
export function stories(_quotes?: Record<string, Quote>): Story[] {
  const now = Date.now();
  return liveContent.get().news.map(item => {
    const currencies = item.currency.split(',').map(value => value.trim()).filter(Boolean);
    const instrument = INSTRUMENTS.find(candidate =>
      currencies.includes(candidate.base) || currencies.includes(candidate.quote)
    ) ?? INSTRUMENTS[0];
    const category = item.currency === 'FX'
      ? 'FX'
      : instrument.cat === 'crypto' ? 'Crypto'
        : instrument.cat === 'stocks' ? 'Equities'
          : instrument.cat === 'metals' ? 'Metals' : 'FX';
    return {
      id: item.id,
      sym: instrument.sym,
      tag: category,
      title: item.title,
      body: item.text || `Published by ${item.source}.`,
      impact: item.impact,
      mins: Math.max(0, Math.floor((now - item.publishedAt) / 60000)),
      read: Math.max(1, Math.ceil((item.text || item.title).split(/\s+/).length / 220)),
      source: item.source,
      url: item.url,
    };
  });
}

export type CalEvent = {
  id: string;
  title: string;
  ccy: string;
  impact: 'High' | 'Medium' | 'Low';
  ts: number;
  forecast?: string;
  previous?: string;
  actual?: string;
  source?: string;
};

/** Returns the latest economic-calendar events from the ShowMyTrades feed; no local schedule is generated. */
export function calendar(): CalEvent[] {
  return liveContent.get().events.map(event => ({
    id: event.id,
    title: event.title,
    ccy: event.ccy,
    impact: event.impact,
    ts: event.ts,
    forecast: event.forecast,
    previous: event.previous,
    actual: event.actual,
    source: 'ShowMyTrades',
  }));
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
