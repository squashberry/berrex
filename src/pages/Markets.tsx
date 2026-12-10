import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../lib/icons';
import { Chips, AssetRow, Delta, AssetIcon, LivePrice, Empty } from '../ui/kit';
import { Sparkline } from '../ui/charts';
import { TopBar } from '../ui/shared';
import { nav, useNav } from '../store/nav';
import { useSettings, toggleWatch } from '../store/settings';
import { market, refreshSymbol, useMarket } from '../engine/market';
import { INSTRUMENTS } from '../engine/instruments';

const LABEL: Record<string, string> = { default: 'Default', gainers: 'Top gainers', losers: 'Top losers', az: 'A to Z', price: 'Price' };

export function MarketBrowser({ demo = false }: { demo?: boolean }) {
  const n = useNav();
  const s = useSettings();
  const { quotes } = useMarket();
  const [q, setQ] = useState('');
  const [view, setView] = useState<'list' | 'tiles'>('list');
  const cat = demo ? n.dcat : n.cat;
  const setCat = (c: string) => (demo ? nav.setDemoCat(c) : nav.setCat(c));
  const open = (sym: string) => nav.push(demo ? 'dasset' : 'asset', { sym });

  useEffect(() => {
    if (demo || cat === 'all') return;
    const refresh = () => {
      const symbols = cat === 'watch'
        ? INSTRUMENTS.filter(i => s.watch.includes(i.sym)).map(i => i.sym)
        : INSTRUMENTS.filter(i => i.cat === cat).map(i => i.sym);
      void market.refreshSymbols(symbols);
    };
    refresh();
    const timer = window.setInterval(() => { if (!document.hidden) refresh(); }, 120000);
    return () => window.clearInterval(timer);
  }, [demo, cat, s.watch]);

  useEffect(() => {
    if (demo) return;
    const term = q.trim().toUpperCase();
    const exact = INSTRUMENTS.find(i => i.sym.toUpperCase() === term);
    if (!exact) return;
    const refresh = () => { void refreshSymbol(exact.sym); };
    refresh();
    const timer = window.setInterval(() => { if (!document.hidden) refresh(); }, 120000);
    return () => window.clearInterval(timer);
  }, [demo, q]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    let r = INSTRUMENTS.filter(i => (cat === 'all' || (cat === 'watch' ? s.watch.includes(i.sym) : i.cat === cat)) && (!term || i.sym.toLowerCase().includes(term) || i.name.toLowerCase().includes(term)));
    const ch = (sym: string) => quotes[sym].change;
    if (n.sort === 'gainers') r = [...r].sort((a, b) => ch(b.sym) - ch(a.sym));
    if (n.sort === 'losers') r = [...r].sort((a, b) => ch(a.sym) - ch(b.sym));
    if (n.sort === 'az') r = [...r].sort((a, b) => a.name.localeCompare(b.name));
    if (n.sort === 'price') r = [...r].sort((a, b) => quotes[b.sym].price - quotes[a.sym].price);
    return r;
  }, [q, cat, n.sort, s.watch, quotes]);

  const count = (c: string) => c === 'all' ? INSTRUMENTS.length : c === 'watch' ? s.watch.length : INSTRUMENTS.filter(i => i.cat === c).length;
  const opts = (['all', 'watch', 'forex', 'crypto', 'metals', 'stocks', 'etfs', 'indices', 'commodities'] as const).map(id => ({ id, label: id === 'all' ? 'All' : id === 'watch' ? '★ Watchlist' : id === 'etfs' ? 'ETFs' : id[0].toUpperCase() + id.slice(1), count: count(id) }));

  return (
    <div className="page-scroll">
      <TopBar demo={demo} />
      <div className="page-title"><h1>{demo ? 'Demo markets' : 'Markets'}</h1><small>{demo ? 'Pick a market to open a paper trade' : 'Live simulated prices across 4 asset classes'}</small></div>
      <div className="search-box"><Icon name="search" size={19} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search assets" aria-label="Search assets" />
        {q && <button className="icon-btn" onClick={() => setQ('')} aria-label="Clear"><Icon name="x" size={16} sw={2.6} /></button>}
        <button className="circle-btn y sm" onClick={() => nav.sheet('sort')} aria-label="Sort"><Icon name="sliders" size={18} sw={2.2} /></button>
      </div>
      <Chips options={opts} value={cat as any} onChange={c => setCat(c)} />
      <div className="list-tools"><small>{list.length} markets · {LABEL[n.sort]}</small>
        <div className="seg-mini"><button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')} aria-label="List"><Icon name="news" size={16} /></button><button className={view === 'tiles' ? 'on' : ''} onClick={() => setView('tiles')} aria-label="Tiles"><Icon name="grid" size={16} /></button></div>
      </div>
      {!list.length && <Empty icon="search" title="No markets found" text={cat === 'watch' ? 'Star a market to pin it to your watchlist.' : 'Try a different search term or category.'} />}
      {view === 'list' ? (
        <div className="list card-list">
          {list.map(i => (
            <AssetRow key={i.sym} sym={i.sym} onClick={() => open(i.sym)} right={demo ? undefined : (
              <span className={s.watch.includes(i.sym) ? 'star on' : 'star'} role="button" tabIndex={0} aria-label="Toggle watchlist" onClick={e => { e.stopPropagation(); toggleWatch(i.sym); }}><Icon name="star" size={18} fill={s.watch.includes(i.sym) ? 'currentColor' : 'none'} /></span>
            )} />
          ))}
        </div>
      ) : (
        <div className="tiles">
          {list.map(i => { const qu = quotes[i.sym]; return (
            <button key={i.sym} className="tile card" onClick={() => open(i.sym)}>
              <div className="tile-top"><AssetIcon sym={i.sym} size={38} /><Delta v={qu.change} /></div>
              <b>{i.sym}</b><small>{i.name}</small>
              <Sparkline data={qu.spark} up={qu.change >= 0} w={130} h={40} />
              <span className="tile-price"><LivePrice sym={i.sym} /></span>
            </button>
          ); })}
        </div>
      )}
    </div>
  );
}

export function Markets() { return <MarketBrowser />; }
