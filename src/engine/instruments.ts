export type Cat = 'forex' | 'crypto' | 'metals' | 'stocks';

export type Instrument = {
  sym: string;
  name: string;
  cat: Cat;
  base: string;
  quote: string;
  price: number;
  /** typical daily volatility as a fraction */
  vol: number;
  digits: number;
  pip: number;
  spreadPips: number;
  lotSize: number;
  sizeLabel: string;
  minSize: number;
  step: number;
  defaultSize: number;
  color: string;
  ink: string;
  glyph: string;
  mcap?: string;
};

const fx = (sym: string, name: string, price: number, vol: number, o: Partial<Instrument> = {}): Instrument => {
  const [base, quote] = sym.split('/');
  const jpy = quote === 'JPY';
  return {
    sym, name, cat: 'forex', base, quote, price, vol, digits: jpy ? 3 : 5, pip: jpy ? 0.01 : 0.0001, spreadPips: 1.2,
    lotSize: 100000, sizeLabel: 'lots', minSize: 0.01, step: 0.01, defaultSize: 0.1,
    color: '#FFDD2A', ink: '#111', glyph: base, ...o,
  };
};

export const INSTRUMENTS: Instrument[] = [
  fx('EUR/USD', 'Euro / US Dollar', 1.1748, 0.0044),
  fx('GBP/USD', 'Pound / US Dollar', 1.3462, 0.0052, { spreadPips: 1.5 }),
  fx('USD/JPY', 'US Dollar / Yen', 147.82, 0.0054, { spreadPips: 1.3 }),
  fx('AUD/USD', 'Aussie / US Dollar', 0.6584, 0.0058, { spreadPips: 1.4 }),
  fx('USD/CAD', 'US Dollar / Loonie', 1.3812, 0.0042, { spreadPips: 1.6 }),
  fx('USD/CHF', 'US Dollar / Franc', 0.8046, 0.0046, { spreadPips: 1.6 }),
  fx('NZD/USD', 'Kiwi / US Dollar', 0.6021, 0.006, { spreadPips: 1.8 }),
  fx('EUR/GBP', 'Euro / Pound', 0.8731, 0.0038, { spreadPips: 1.5 }),
  fx('EUR/JPY', 'Euro / Yen', 173.64, 0.0062, { spreadPips: 2 }),
  fx('GBP/JPY', 'Pound / Yen', 199.02, 0.0072, { spreadPips: 2.6 }),
  {
    sym: 'XAU/USD', name: 'Gold', cat: 'metals', base: 'XAU', quote: 'USD', price: 3825.6, vol: 0.011, digits: 2, pip: 0.1, spreadPips: 3,
    lotSize: 100, sizeLabel: 'lots', minSize: 0.01, step: 0.01, defaultSize: 0.1, color: '#FFD23F', ink: '#5b4300', glyph: 'Au',
  },
  {
    sym: 'XAG/USD', name: 'Silver', cat: 'metals', base: 'XAG', quote: 'USD', price: 45.18, vol: 0.019, digits: 3, pip: 0.01, spreadPips: 3,
    lotSize: 5000, sizeLabel: 'lots', minSize: 0.01, step: 0.01, defaultSize: 0.1, color: '#C9D1D9', ink: '#3b4450', glyph: 'Ag',
  },
  {
    sym: 'BTC/USD', name: 'Bitcoin', cat: 'crypto', base: 'BTC', quote: 'USD', price: 102480, vol: 0.026, digits: 2, pip: 1, spreadPips: 18,
    lotSize: 1, sizeLabel: 'BTC', minSize: 0.001, step: 0.001, defaultSize: 0.05, color: '#F7931A', ink: '#fff', glyph: '₿', mcap: '$2.0T',
  },
  {
    sym: 'ETH/USD', name: 'Ethereum', cat: 'crypto', base: 'ETH', quote: 'USD', price: 3642.4, vol: 0.031, digits: 2, pip: 0.1, spreadPips: 8,
    lotSize: 1, sizeLabel: 'ETH', minSize: 0.01, step: 0.01, defaultSize: 0.5, color: '#627EEA', ink: '#fff', glyph: 'Ξ', mcap: '$440B',
  },
  {
    sym: 'SOL/USD', name: 'Solana', cat: 'crypto', base: 'SOL', quote: 'USD', price: 214.36, vol: 0.043, digits: 2, pip: 0.01, spreadPips: 8,
    lotSize: 1, sizeLabel: 'SOL', minSize: 0.1, step: 0.1, defaultSize: 5, color: '#14F195', ink: '#06231b', glyph: '◎', mcap: '$102B',
  },
  {
    sym: 'XRP/USD', name: 'Ripple', cat: 'crypto', base: 'XRP', quote: 'USD', price: 2.3144, vol: 0.045, digits: 4, pip: 0.0001, spreadPips: 14,
    lotSize: 1, sizeLabel: 'XRP', minSize: 1, step: 1, defaultSize: 500, color: '#23292F', ink: '#fff', glyph: '✕', mcap: '$132B',
  },
  {
    sym: 'ADA/USD', name: 'Cardano', cat: 'crypto', base: 'ADA', quote: 'USD', price: 0.8214, vol: 0.046, digits: 4, pip: 0.0001, spreadPips: 14,
    lotSize: 1, sizeLabel: 'ADA', minSize: 1, step: 1, defaultSize: 1000, color: '#0033AD', ink: '#fff', glyph: '₳', mcap: '$29B',
  },
  {
    sym: 'BNB/USD', name: 'BNB', cat: 'crypto', base: 'BNB', quote: 'USD', price: 702.1, vol: 0.028, digits: 2, pip: 0.1, spreadPips: 8,
    lotSize: 1, sizeLabel: 'BNB', minSize: 0.01, step: 0.01, defaultSize: 1, color: '#F3BA2F', ink: '#3a2a00', glyph: 'B', mcap: '$101B',
  },
  {
    sym: 'DOGE/USD', name: 'Dogecoin', cat: 'crypto', base: 'DOGE', quote: 'USD', price: 0.2136, vol: 0.055, digits: 5, pip: 0.00001, spreadPips: 20,
    lotSize: 1, sizeLabel: 'DOGE', minSize: 10, step: 10, defaultSize: 2000, color: '#C2A633', ink: '#fff', glyph: 'Ð', mcap: '$31B',
  },
  ...([
    ['AAPL', 'Apple Inc.', 238.4, 0.015, '#111111', '#fff', '$3.6T'],
    ['AMZN', 'Amazon', 218.94, 0.019, '#FF9900', '#111', '$2.3T'],
    ['GOOGL', 'Alphabet', 142.12, 0.017, '#4285F4', '#fff', '$1.8T'],
    ['MSFT', 'Microsoft', 428.3, 0.014, '#00A4EF', '#fff', '$3.2T'],
    ['NVDA', 'NVIDIA', 138.7, 0.03, '#76B900', '#0b1a00', '$3.4T'],
    ['TSLA', 'Tesla', 351.2, 0.036, '#E31937', '#fff', '$1.1T'],
  ] as const).map(([sym, name, price, vol, color, ink, mcap]): Instrument => ({
    sym, name, cat: 'stocks', base: sym, quote: 'USD', price, vol, digits: 2, pip: 0.01, spreadPips: 2,
    lotSize: 1, sizeLabel: 'shares', minSize: 1, step: 1, defaultSize: 10, color, ink, glyph: sym[0], mcap,
  })),
];

export const BY_SYM: Record<string, Instrument> = Object.fromEntries(INSTRUMENTS.map(i => [i.sym, i]));

export const CATS: { id: Cat | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'forex', label: 'Forex' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'metals', label: 'Metals' },
  { id: 'stocks', label: 'Stocks' },
];

export const CURRENCY_SYMBOL: Record<string, string> = { EUR: '€', USD: '$', GBP: '£', JPY: '¥', AUD: 'A$', CAD: 'C$', CHF: 'Fr', NZD: 'NZ$' };
