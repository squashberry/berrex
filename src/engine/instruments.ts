export type Cat = 'forex' | 'crypto' | 'metals' | 'stocks' | 'etfs' | 'indices' | 'synthetics' | 'commodities';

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
  /** BerreX-generated market. Never request quotes or candles from external providers. */
  simulated?: boolean;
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


const listed = (
  sym: string, name: string, cat: Cat, price: number, vol = 0.02,
  o: Partial<Instrument> = {},
): Instrument => {
  const color = cat === 'crypto' ? '#64748b'
    : cat === 'metals' ? '#B5A16B'
    : cat === 'indices' ? '#5778A8'
    : cat === 'commodities' ? '#A87942'
    : cat === 'etfs' ? '#477D83'
    : '#4776A8';
  const ink = '#fff';
  const base = cat === 'crypto' ? sym.replace('/USD', '') : sym;
  const isCrypto = cat === 'crypto';
  const isShares = cat === 'stocks' || cat === 'etfs';
  const tiny = price > 0 && price < 0.01;
  const small = price > 0 && price < 1;
  return {
    sym, name, cat, base, quote: 'USD', price, vol,
    digits: tiny ? 7 : small ? 5 : 2,
    pip: tiny ? 0.000001 : small ? 0.0001 : 0.01,
    spreadPips: isCrypto ? 12 : 2,
    lotSize: 1,
    sizeLabel: isCrypto ? base : isShares ? 'shares' : 'contracts',
    minSize: isCrypto ? (tiny ? 100 : small ? 1 : 0.001) : 1,
    step: isCrypto ? (tiny ? 100 : small ? 1 : 0.001) : 1,
    defaultSize: isCrypto ? (tiny ? 10000 : small ? 100 : 1) : 10,
    color, ink, glyph: isCrypto ? base.slice(0, 3) : sym.replace(/^\^/, '').slice(0, 4),
    ...o,
  };
};

const extraForex: Instrument[] = [
  fx('AUD/JPY', 'Australian Dollar / Japanese Yen', 99, 0.006),
  fx('CAD/JPY', 'Canadian Dollar / Japanese Yen', 108, 0.005),
  fx('CHF/JPY', 'Swiss Franc / Japanese Yen', 170, 0.005),
  fx('NZD/JPY', 'New Zealand Dollar / Japanese Yen', 90, 0.006),
  fx('EUR/CHF', 'Euro / Swiss Franc', 0.95, 0.004),
  fx('GBP/CHF', 'Pound / Swiss Franc', 1.08, 0.006),
  fx('EUR/CAD', 'Euro / Canadian Dollar', 1.55, 0.005),
  fx('EUR/AUD', 'Euro / Australian Dollar', 1.78, 0.006),
  fx('EUR/NZD', 'Euro / New Zealand Dollar', 1.93, 0.007),
  fx('GBP/AUD', 'Pound / Australian Dollar', 2.04, 0.007),
  fx('GBP/CAD', 'Pound / Canadian Dollar', 1.87, 0.006),
  fx('GBP/NZD', 'Pound / New Zealand Dollar', 2.25, 0.008),
  fx('AUD/CAD', 'Australian Dollar / Canadian Dollar', 0.91, 0.005),
  fx('AUD/CHF', 'Australian Dollar / Swiss Franc', 0.53, 0.005),
  fx('AUD/NZD', 'Australian Dollar / New Zealand Dollar', 1.09, 0.005),
  fx('NZD/CAD', 'New Zealand Dollar / Canadian Dollar', 0.83, 0.006),
  fx('NZD/CHF', 'New Zealand Dollar / Swiss Franc', 0.48, 0.006),
  fx('CAD/CHF', 'Canadian Dollar / Swiss Franc', 0.58, 0.005),
];

const extraCrypto: Instrument[] = [
  ['BCH/USD', 'Bitcoin Cash', 'BCH', 520, 0.04],
  ['LTC/USD', 'Litecoin', 'Ł', 95, 0.035],
  ['LINK/USD', 'Chainlink', 'LINK', 16, 0.045],
  ['AVAX/USD', 'Avalanche', 'AVAX', 35, 0.05],
  ['DOT/USD', 'Polkadot', 'DOT', 7, 0.045],
  ['TRX/USD', 'TRON', 'TRX', 0.25, 0.025],
  ['XLM/USD', 'Stellar', 'XLM', 0.3, 0.04],
  ['SHIB/USD', 'Shiba Inu', 'SHIB', 0.00002, 0.06],
  ['TON/USD', 'Toncoin', 'TON', 5, 0.05],
  ['SUI/USD', 'Sui', 'SUI', 3, 0.06],
  ['HBAR/USD', 'Hedera', 'HBAR', 0.2, 0.05],
  ['XMR/USD', 'Monero', 'XMR', 300, 0.035],
  ['ETC/USD', 'Ethereum Classic', 'ETC', 28, 0.045],
  ['NEAR/USD', 'NEAR Protocol', 'NEAR', 5, 0.05],
  ['ICP/USD', 'Internet Computer', 'ICP', 12, 0.055],
  ['APT/USD', 'Aptos', 'APT', 9, 0.055],
  ['FIL/USD', 'Filecoin', 'FIL', 6, 0.055],
  ['UNI/USD', 'Uniswap', 'UNI', 12, 0.05],
  ['AAVE/USD', 'Aave', 'AAVE', 180, 0.05],
  ['ATOM/USD', 'Cosmos', 'ATOM', 8, 0.05],
  ['CRO/USD', 'Cronos', 'CRO', 0.15, 0.045],
  ['ARB/USD', 'Arbitrum', 'ARB', 1.1, 0.06],
  ['OP/USD', 'Optimism', 'OP', 2, 0.06],
  ['POL/USD', 'POL', 'POL', 0.4, 0.055],
  ['PEPE/USD', 'Pepe', 'PEPE', 0.00001, 0.07],
  ['BONK/USD', 'Bonk', 'BONK', 0.00003, 0.07],
  ['VET/USD', 'VeChain', 'VET', 0.04, 0.05],
  ['ALGO/USD', 'Algorand', 'ALGO', 0.3, 0.05],
  ['GRT/USD', 'The Graph', 'GRT', 0.2, 0.055],
  ['MANA/USD', 'Decentraland', 'MANA', 0.5, 0.06],
].map(([sym, name, glyph, price, vol]) =>
  listed(String(sym), String(name), 'crypto', Number(price), Number(vol), { glyph: String(glyph) })
);

const extraMetals: Instrument[] = [
  listed('XPT/USD', 'Platinum', 'metals', 1000, 0.018, { base: 'XPT', glyph: 'Pt', lotSize: 50, sizeLabel: 'lots', minSize: 0.01, step: 0.01 }),
  listed('XPD/USD', 'Palladium', 'metals', 1000, 0.022, { base: 'XPD', glyph: 'Pd', lotSize: 100, sizeLabel: 'lots', minSize: 0.01, step: 0.01 }),
];

const extraStocks: Instrument[] = [
  ['META', 'Meta Platforms', 600], ['NFLX', 'Netflix', 900], ['AVGO', 'Broadcom', 350],
  ['JPM', 'JPMorgan Chase', 250], ['V', 'Visa', 350], ['MA', 'Mastercard', 550],
  ['COST', 'Costco', 950], ['WMT', 'Walmart', 100], ['ORCL', 'Oracle', 180],
  ['CRM', 'Salesforce', 300], ['AMD', 'Advanced Micro Devices', 150], ['INTC', 'Intel', 25],
  ['QCOM', 'Qualcomm', 170], ['CSCO', 'Cisco', 65], ['IBM', 'IBM', 300],
  ['DIS', 'Walt Disney', 110], ['UBER', 'Uber', 90], ['PYPL', 'PayPal', 80],
  ['COIN', 'Coinbase', 250], ['PLTR', 'Palantir', 100], ['SHOP', 'Shopify', 120],
  ['TSM', 'Taiwan Semiconductor', 250], ['ASML', 'ASML', 900], ['MU', 'Micron', 100],
  ['LLY', 'Eli Lilly', 800], ['NVO', 'Novo Nordisk', 70], ['UNH', 'UnitedHealth', 300],
  ['JNJ', 'Johnson & Johnson', 160], ['XOM', 'Exxon Mobil', 120], ['CVX', 'Chevron', 160],
].map(([sym, name, price]) =>
  listed(String(sym), String(name), 'stocks', Number(price), 0.02, {
    base: String(sym), sizeLabel: 'shares', glyph: String(sym).slice(0, 2),
  })
);

const extraEtfs: Instrument[] = [
  ['SPY', 'SPDR S&P 500 ETF', 600], ['QQQ', 'Invesco QQQ Trust', 520],
  ['DIA', 'SPDR Dow Jones Industrial Average ETF', 450], ['IWM', 'iShares Russell 2000 ETF', 220],
  ['VOO', 'Vanguard S&P 500 ETF', 550], ['IVV', 'iShares Core S&P 500 ETF', 600],
  ['VTI', 'Vanguard Total Stock Market ETF', 300], ['SCHD', 'Schwab US Dividend Equity ETF', 30],
  ['ARKK', 'ARK Innovation ETF', 60], ['GLD', 'SPDR Gold Shares', 300],
  ['SLV', 'iShares Silver Trust', 30], ['TLT', 'iShares 20+ Year Treasury Bond ETF', 90],
  ['HYG', 'iShares iBoxx High Yield Corporate Bond ETF', 80],
  ['EEM', 'iShares MSCI Emerging Markets ETF', 45], ['EFA', 'iShares MSCI EAFE ETF', 90],
  ['XLF', 'Financial Select Sector SPDR Fund', 50], ['XLK', 'Technology Select Sector SPDR Fund', 250],
  ['XLE', 'Energy Select Sector SPDR Fund', 90], ['XLV', 'Health Care Select Sector SPDR Fund', 150],
  ['XLI', 'Industrial Select Sector SPDR Fund', 130], ['XLY', 'Consumer Discretionary Select Sector SPDR Fund', 200],
  ['SOXX', 'iShares Semiconductor ETF', 250], ['IBIT', 'iShares Bitcoin Trust ETF', 60],
].map(([sym, name, price]) =>
  listed(String(sym), String(name), 'etfs', Number(price), 0.012, {
    base: String(sym), sizeLabel: 'shares', glyph: String(sym).slice(0, 2),
  })
);

const extraIndices: Instrument[] = [
  ['^GSPC', 'S&P 500', 6000], ['^DJI', 'Dow Jones Industrial Average', 44000],
  ['^IXIC', 'NASDAQ Composite', 20000], ['^NDX', 'NASDAQ 100', 22000],
  ['^RUT', 'Russell 2000', 2200], ['^VIX', 'CBOE Volatility Index', 20],
  ['^FTSE', 'FTSE 100', 8500], ['^GDAXI', 'DAX', 23000], ['^FCHI', 'CAC 40', 8000],
  ['^N225', 'Nikkei 225', 40000], ['^HSI', 'Hang Seng Index', 23000],
  ['^STOXX50E', 'EURO STOXX 50', 5000], ['^AXJO', 'S&P/ASX 200', 8000],
  ['^BSESN', 'BSE Sensex', 80000], ['^NSEI', 'NIFTY 50', 25000],
  ['^KS11', 'KOSPI Composite Index', 2700],
].map(([sym, name, price]) =>
  listed(String(sym), String(name), 'indices', Number(price), 0.012, {
    base: String(sym), sizeLabel: 'contracts', glyph: String(sym).replace(/^\^/, '').slice(0, 3),
  })
);


/** BerreX-owned synthetic indices. These never use an external quote provider. */
const syntheticIndices: Instrument[] = [
  ['V10/USD', 'Volatility 10 Index', 1000, 0.035, 'V10'],
  ['V25/USD', 'Volatility 25 Index', 1000, 0.055, 'V25'],
  ['V50/USD', 'Volatility 50 Index', 1000, 0.085, 'V50'],
  ['V75/USD', 'Volatility 75 Index', 1000, 0.12, 'V75'],
  ['V100/USD', 'Volatility 100 Index', 1000, 0.16, 'V100'],
  ['V10_1S/USD', 'Volatility 10 (1s) Index', 1000, 0.045, 'V10 1s'],
  ['V25_1S/USD', 'Volatility 25 (1s) Index', 1000, 0.07, 'V25 1s'],
  ['V50_1S/USD', 'Volatility 50 (1s) Index', 1000, 0.11, 'V50 1s'],
  ['V75_1S/USD', 'Volatility 75 (1s) Index', 1000, 0.15, 'V75 1s'],
  ['V100_1S/USD', 'Volatility 100 (1s) Index', 1000, 0.19, 'V100 1s'],
  ['V150_1S/USD', 'Volatility 150 (1s) Index', 1000, 0.23, 'V150 1s'],
  ['V250_1S/USD', 'Volatility 250 (1s) Index', 1000, 0.28, 'V250 1s'],
  ['BOOM300/USD', 'Boom 300 Index', 10000, 0.12, 'B300'],
  ['BOOM500/USD', 'Boom 500 Index', 10000, 0.15, 'B500'],
  ['BOOM600/USD', 'Boom 600 Index', 10000, 0.17, 'B600'],
  ['BOOM900/USD', 'Boom 900 Index', 10000, 0.21, 'B900'],
  ['BOOM1000/USD', 'Boom 1000 Index', 10000, 0.24, 'B1000'],
  ['CRASH300/USD', 'Crash 300 Index', 10000, 0.12, 'C300'],
  ['CRASH500/USD', 'Crash 500 Index', 10000, 0.15, 'C500'],
  ['CRASH600/USD', 'Crash 600 Index', 10000, 0.17, 'C600'],
  ['CRASH900/USD', 'Crash 900 Index', 10000, 0.21, 'C900'],
  ['CRASH1000/USD', 'Crash 1000 Index', 10000, 0.24, 'C1000'],
  ['JUMP10/USD', 'Jump 10 Index', 1000, 0.10, 'J10'],
  ['JUMP25/USD', 'Jump 25 Index', 1000, 0.13, 'J25'],
  ['JUMP50/USD', 'Jump 50 Index', 1000, 0.17, 'J50'],
  ['JUMP75/USD', 'Jump 75 Index', 1000, 0.21, 'J75'],
  ['JUMP100/USD', 'Jump 100 Index', 1000, 0.25, 'J100'],
  ['STEP/USD', 'Step Index', 1000, 0.035, 'STEP'],
  ['MULTI_STEP/USD', 'Multi Step Index', 1000, 0.075, 'MSTEP'],
  ['RANGE100/USD', 'Range Break 100 Index', 1000, 0.055, 'RB100'],
  ['RANGE200/USD', 'Range Break 200 Index', 1000, 0.075, 'RB200'],
  ['DRIFT10/USD', 'Drift Switch 10 Index', 1000, 0.065, 'D10'],
  ['DRIFT20/USD', 'Drift Switch 20 Index', 1000, 0.085, 'D20'],
  ['DRIFT30/USD', 'Drift Switch 30 Index', 1000, 0.105, 'D30'],
  ['DRIFT40/USD', 'Drift Switch 40 Index', 1000, 0.125, 'D40'],
  ['DRIFT50/USD', 'Drift Switch 50 Index', 1000, 0.145, 'D50'],
].map(([sym, name, price, vol, glyph]) => ({
  sym: String(sym), name: String(name), cat: 'synthetics' as const,
  base: String(sym).split('/')[0], quote: 'USD', price: Number(price), vol: Number(vol),
  digits: 2, pip: 0.01, spreadPips: 2, lotSize: 1, sizeLabel: 'contracts',
  minSize: 0.1, step: 0.1, defaultSize: 1, color: '#5778A8', ink: '#fff',
  glyph: String(glyph), simulated: true,
}));

const extraCommodities: Instrument[] = [
  ['CL=F', 'WTI Crude Oil', 75], ['BZ=F', 'Brent Crude Oil', 80], ['NG=F', 'Natural Gas', 3],
  ['RB=F', 'RBOB Gasoline', 2.3], ['HO=F', 'Heating Oil', 2.5], ['ZC=F', 'Corn', 450],
  ['ZW=F', 'Wheat', 600], ['ZS=F', 'Soybeans', 1100], ['ZM=F', 'Soybean Meal', 300],
  ['ZL=F', 'Soybean Oil', 45], ['KC=F', 'Coffee', 300], ['SB=F', 'Sugar No. 11', 20],
  ['CC=F', 'Cocoa', 7000], ['CT=F', 'Cotton', 70], ['LE=F', 'Live Cattle', 180],
  ['HE=F', 'Lean Hogs', 90], ['HG=F', 'Copper', 5],
].map(([sym, name, price]) =>
  listed(String(sym), String(name), 'commodities', Number(price), 0.02, {
    base: String(sym), sizeLabel: 'contracts', glyph: String(sym).slice(0, 2),
  })
);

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
  {
    sym: 'BRX/USD', name: 'BerreX', cat: 'crypto', base: 'BRX', quote: 'USD', price: 1, vol: 0.075,
    digits: 4, pip: 0.0001, spreadPips: 2, lotSize: 1, sizeLabel: 'BRX', minSize: 1, step: 1, defaultSize: 100,
    color: '#2563EB', ink: '#fff', glyph: 'B', simulated: true,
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
  ...extraForex,
  ...extraCrypto,
  ...extraMetals,
  ...extraStocks,
  ...extraEtfs,
  ...extraIndices,
  ...syntheticIndices,
  ...extraCommodities,
];

export const BY_SYM: Record<string, Instrument> = Object.fromEntries(INSTRUMENTS.map(i => [i.sym, i]));

export const CATS: { id: Cat | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'forex', label: 'Forex' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'metals', label: 'Metals' },
  { id: 'stocks', label: 'Stocks' },
  { id: 'etfs', label: 'ETFs' },
  { id: 'indices', label: 'Indices' },
  { id: 'synthetics', label: 'Synthetic Indices' },
  { id: 'commodities', label: 'Commodities' },
];

export const CURRENCY_SYMBOL: Record<string, string> = { EUR: '€', USD: '$', GBP: '£', JPY: '¥', AUD: 'A$', CAD: 'C$', CHF: 'Fr', NZD: 'NZ$' };
