import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { nav, useNav, type Route } from './store/nav';
import { settings, useSettings } from './store/settings';
import { useToasts, toast } from './store/toast';
import { Icon, type IconName } from './lib/icons';
import { LogoMark, LogoLockup, Wordmark } from './ui/Logo';
import { PAGES, SHEETS, TABS } from './registry';
import { Splash, Welcome } from './pages/Onboarding';
import { AuthView } from './pages/Auth';
import { auth, useAuth, useIsGuest } from './store/auth';
import { initializeAuth, onAuthStateChange } from './engine/auth';
import { clock } from './lib/fmt';
import { syncGiftCardSubscription } from './engine/plans';
import { startProPlusWorkspaceSync } from './engine/workspace';
import { AdPopup } from './ui/AdPopup';
import { NagScheduler } from './ui/NagPopups';

function useTheme() {
  const { theme } = useSettings();
  useEffect(() => {
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0d0d0d' : '#f4f4f2');
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}

function useNowClock() {
  const [t, setT] = useState(Date.now());
  useEffect(() => { const i = window.setInterval(() => setT(Date.now()), 15000); return () => window.clearInterval(i); }, []);
  return clock(t);
}

function useHistorySync() {
  const n = useNav();
  const depth = n.stack.filter(r => !r.leaving).length + n.sheets.filter(r => !r.leaving).length;
  const prev = useRef(0), ignore = useRef(0), fromPop = useRef(false);
  useEffect(() => {
    if (depth > prev.current) for (let i = prev.current; i < depth; i++) history.pushState({ b: 1 }, '');
    else if (depth < prev.current) {
      if (fromPop.current) fromPop.current = false;
      else { ignore.current++; history.go(-(prev.current - depth)); }
    }
    prev.current = depth;
  }, [depth]);
  useEffect(() => {
    const onPop = () => {
      if (ignore.current > 0) { ignore.current--; return; }
      fromPop.current = true;
      nav.back();
      window.setTimeout(() => { fromPop.current = false; }, 50);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { nav.back(); return; }
      // Desktop: "/" or Ctrl/Cmd+K opens search, unless typing in a field.
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        const st = nav.get();
        if (st.fx || st.sheets.some(r => !r.leaving)) return;
        e.preventDefault(); nav.sheet('search');
      }
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('popstate', onPop); window.removeEventListener('keydown', onKey); };
  }, []);
}

/** Desktop sidebar footer: who is signed in, or a way to sign in. */
function SideUser() {
  const n = useNav();
  const s = useSettings();
  const guest = useIsGuest();
  if (n.mode !== 'main') return null;
  const name = guest ? 'Guest' : s.profile?.name || 'Trader';
  return (
    <button className="side-user" onClick={() => (guest ? nav.push('auth', { mode: 'signin' }) : nav.tab('profile'))} aria-label={guest ? 'Sign in' : 'Open profile'}>
      <span className="su-av">{name.slice(0, 1).toUpperCase()}</span>
      <span className="su-text"><b>{name}</b><small>{guest ? 'Sign in to unlock everything' : s.profile?.email || 'View profile'}</small></span>
      <Icon name="chevR" size={16} sw={2.6} />
    </button>
  );
}

function TabBar() {
  const n = useNav();
  const guest = useIsGuest();
  const tabs = TABS[n.mode];
  const active = n.tabs[n.mode];
  const hidden = n.stack.some(r => !r.leaving);
  const mid = Math.floor(tabs.length / 2);
  const item = (t: (typeof tabs)[number]) => (
    <button key={t.id} className={active === t.id ? 'tab on' : 'tab'} onClick={() => nav.tab(t.id)} aria-label={guest && t.id !== 'home' ? `${t.label} (sign in required)` : t.label} aria-current={active === t.id}>
      <span className="tab-ico"><Icon name={t.icon as IconName} size={22} sw={2} fill={active === t.id && t.fill ? 'currentColor' : 'none'} />{guest && t.id !== 'home' && <i className="tab-lock"><Icon name="lock" size={9} sw={3} /></i>}</span>
      <small>{t.label}</small>
    </button>
  );
  return (
    <nav className={`tabbar ${hidden ? 'hidden' : ''} ${n.mode}`} aria-label="Primary">
      <div className="side-brand">{n.mode === 'demo' ? <><LogoMark size={38} /><Wordmark size={24} light /><em>DEMO</em></> : <LogoLockup size={38} wordSize={24} />}</div>
      {tabs.slice(0, mid).map(item)}
      <button className="tab-fab" onClick={() => (n.mode === 'main' ? nav.switchMode('demo') : nav.sheet('dpicker'))} aria-label={n.mode === 'main' ? 'Open Demo Arena' : 'New trade'}>
        <span className="fab-ring" />
        <span className="fab-core"><Icon name={n.mode === 'main' ? 'swap' : 'plus'} size={26} sw={2.5} />{guest && n.mode === 'main' && <i className="fab-lock"><Icon name="lock" size={10} sw={3} /></i>}</span>
        <small>{n.mode === 'main' ? 'Demo' : 'Trade'}</small>
        <span className="fab-text"><b>{n.mode === 'main' ? 'Demo Arena' : 'New trade'}</b><small>{n.mode === 'main' ? 'Practice with $10,000' : 'Open a demo position'}</small></span>
      </button>
      {tabs.slice(mid).map(item)}
      {n.mode === 'demo' && <button className="side-exit" onClick={() => nav.switchMode('main')}><Icon name="logout" size={18} sw={2.4} /> Exit to live app</button>}
      <SideUser />
    </nav>
  );
}

function Screen({ r, z }: { r: Route; z: number }) {
  const C = PAGES[r.name];
  if (!C) return null;
  return (
    <div className={r.leaving ? 'layer page leaving' : 'layer page'} style={{ zIndex: z }}>
      <Suspense fallback={null}><C params={r.params ?? {}} /></Suspense>
    </div>
  );
}

function SheetLayer({ r, index, total }: { r: Route; index: number; total: number }) {
  const def = SHEETS[r.name];
  if (!def) return null;
  const C = def.C;
  const under = total - index - 1;
  const live = !r.leaving;
  const kind = def.kind ?? 'sheet';
  return (
    <div className={`sheet-layer ${kind} ${r.leaving ? 'leaving' : ''}`} style={{ zIndex: 100 + index * 2 }} data-under={Math.min(under, 3)}>
      <div className="backdrop" onClick={() => live && nav.closeSheet(r.key)} />
      <div className="sheet-panel" role="dialog" aria-modal="true">
        {kind !== 'dialog' && <button className="grabber" aria-label="Close" onClick={() => nav.closeSheet(r.key)} />}
        {kind !== 'dialog' && <button className="sheet-x" aria-label="Close" onClick={() => nav.closeSheet(r.key)}><Icon name="x" size={18} sw={2.6} /></button>}
        <Suspense fallback={null}><C params={r.params ?? {}} close={() => nav.closeSheet(r.key)} /></Suspense>
      </div>
    </div>
  );
}

function Toasts() {
  const list = useToasts();
  return (
    <div className="toasts" aria-live="polite">
      {list.map(t => (
        <button key={t.id} className={`toast ${t.tone}`} onClick={() => toast.dismiss(t.id)}>
          <span className="toast-ico"><Icon name={t.icon ?? (t.tone === 'bad' ? 'x' : t.tone === 'ok' ? 'check' : 'bell')} size={18} sw={2.6} /></span>
          <span><b>{t.title}</b>{t.body && <small>{t.body}</small>}</span>
        </button>
      ))}
    </div>
  );
}

function ModeFx() {
  const { fx } = useNav();
  if (!fx) return null;
  return (
    <div className={`mode-fx to-${fx}`} aria-hidden="true">
      <div className="mode-fx-inner"><LogoMark size={96} /><Wordmark size={34} /><small>{fx === 'demo' ? 'Entering Demo Arena' : 'Back to the market desk'}</small></div>
    </div>
  );
}

function Tips() {
  const s = useSettings();
  const n = useNav();
  useEffect(() => {
    if (!s.tips || n.mode !== 'main') return;
    if (Date.now() - s.lastTip < 6 * 3600 * 1000) return;
    const id = window.setTimeout(() => {
      const st = nav.get();
      if (st.sheets.length || st.stack.length || st.fx) return;
      settings.set({ lastTip: Date.now() });
      nav.sheet('tip', { i: Math.floor(Math.random() * 4) });
    }, 22000);
    return () => window.clearTimeout(id);
  }, [s.tips, s.lastTip, n.mode]);
  return null;
}

function Main() {
  const n = useNav();
  useHistorySync();
  const Tab = useMemo(() => PAGES[n.tabs[n.mode]], [n.tabs, n.mode]);
  const topLive = n.stack.filter(r => !r.leaving).length;
  return (
    <>
      <div className={`layer tabs-layer ${topLive ? 'covered' : ''}`} key={n.mode + n.tabs[n.mode]}>
        <Suspense fallback={null}>{Tab && <Tab params={{}} />}</Suspense>
      </div>
      {n.stack.map((r, i) => <Screen key={r.key} r={r} z={20 + i} />)}
      <TabBar />
      {n.sheets.map((r, i) => <SheetLayer key={r.key} r={r} index={i} total={n.sheets.length} />)}
      <Tips />
      <AdPopup />
      <NagScheduler />
    </>
  );
}

export default function App() {
  useTheme();
  const s = useSettings();
  const n = useNav();
  const time = useNowClock();
  const [phase, setPhase] = useState<'splash' | 'welcome' | 'profile' | 'app'>('splash');
  const [authReady, setAuthReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    let active = true;
    let stopListening: () => void = () => {};
    try {
      stopListening = onAuthStateChange((nextUser, event) => {
        if (!active) return;
        if (nextUser) auth.setUser(nextUser);
        else if (event === 'SIGNED_OUT') auth.clear();
      });
    } catch {
      // Cloudflare Pages is the supported BerreX sign-in origin.
    }
    void initializeAuth()
      .then(restored => {
        if (!active) return;
        if (restored) auth.setUser(restored);
        else if (settings.get().accountId) auth.clear();
        setAuthReady(true);
      })
      .catch(() => {
        if (!active) return;
        if (settings.get().accountId) auth.clear();
        setAuthReady(true);
      });
    return () => { active = false; stopListening(); };
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;
    let stopWorkspace: () => void = () => {};
    const activate = async () => {
      await syncGiftCardSubscription();
      if (!active) return;
      const stop = await startProPlusWorkspaceSync();
      if (!active) stop();
      else stopWorkspace = stop;
    };
    void activate();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncGiftCardSubscription();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      stopWorkspace();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [authReady, user?.id, s.sub?.plan, s.sub?.expiresAt]);

  useEffect(() => {
    const expiryCheck = window.setInterval(() => {
      const sub = settings.get().sub;
      if (sub?.source === 'giftcard' && sub.expiresAt && sub.expiresAt <= Date.now()) {
        settings.set({ sub: undefined });
      }
    }, 30000);
    return () => window.clearInterval(expiryCheck);
  }, []);

  useEffect(() => {
    if (!splashDone || !authReady) return;
    if (user) {
      settings.set({ onboarded: true });
      setPhase('app');
    } else {
      setPhase(s.onboarded ? 'app' : 'welcome');
    }
  }, [splashDone, authReady, user?.id, s.onboarded]);

  useEffect(() => {
    document.documentElement.dataset.mode = n.mode;
    try { localStorage.setItem('berrex2:haptics', String(s.haptics)); } catch { /* ignore */ }
  }, [n.mode, s.haptics]);

  const afterSplash = () => setSplashDone(true);

  return (
    <div className="stage" data-mode={n.mode}>
      <div className="stage-deco" aria-hidden="true">
        <i className="ghost g1" /><i className="ghost g2" /><i className="ghost g3" /><i className="ghost g4" />
        <i className="orb o1" /><i className="orb o2" />
      </div>
      <div className="device" data-phase={phase}>
        <div className="statusbar" aria-hidden="true">
          <span>{time}</span>
          <span className="sb-icons"><Icon name="wifi" size={15} sw={2.3} /><span className="sb-bat"><i /></span></span>
        </div>
        <div className="screen">
          {phase === 'splash' && <Splash onDone={afterSplash} />}
          {phase === 'welcome' && <Welcome onDone={() => setPhase('profile')} />}
          {phase === 'profile' && <AuthView initial="signup" onBack={() => setPhase('welcome')} onDone={() => { settings.set({ onboarded: true }); setPhase('app'); }} onGuest={() => { auth.clear(); settings.set({ onboarded: true }); setPhase('app'); }} />}
          {phase === 'profile' && n.sheets.map((r, i) => <SheetLayer key={r.key} r={r} index={i} total={n.sheets.length} />)}
          {phase === 'app' && <Main />}
          {phase === 'app' && <ModeFx />}
          <Toasts />
        </div>
        <i className="home-indicator" aria-hidden="true" />
      </div>
    </div>
  );
}
