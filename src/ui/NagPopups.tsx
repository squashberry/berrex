import { useEffect, useRef, useState } from 'react';
import { nav } from '../store/nav';
import { toast } from '../store/toast';
import { Button } from './kit';
import { LogoMark } from './Logo';
import { Icon, type IconName } from '../lib/icons';
import { usePwa, promptInstall, enableNotifications, type PwaState } from '../engine/pwa';

/**
 * Reminder popups: "Install the app" and "Turn on notifications".
 * The first one appears FIRST_MS after the app opens, then they come back
 * every LOOP_MS until the app is installed / notifications are on. "Not now" only snoozes.
 */
const FIRST_MS = 10_000;
const LOOP_MS = 3 * 60_000;
/** Never interrupt these pages (payment, sign-in). Any open sheet also blocks a reminder. */
const BLOCKED_PAGES = new Set(['plans', 'auth']);
/** Gap after a popup closes before the next reminder may open. */
const GAP_MS = 1_500;

type Kind = 'installapp' | 'notifyme';
const KINDS: Kind[] = ['installapp', 'notifyme'];

const eligible = (k: Kind, s: PwaState) => k === 'installapp' ? !s.installed && s.install !== 'none' : s.notify === 'default';

function calm(): boolean {
  const s = nav.get();
  if (s.fx || document.visibilityState !== 'visible') return false;
  if (s.sheets.some(r => !r.leaving)) return false;
  const top = s.stack.filter(r => !r.leaving).at(-1);
  if (top && BLOCKED_PAGES.has(top.name)) return false;
  if (document.querySelector('.ad-pop')) return false; // an ad popup is on screen
  return true;
}

export function NagScheduler() {
  const state = usePwa();
  const ref = useRef(state);
  ref.current = state;

  useEffect(() => {
    const t0 = Date.now();
    const due: Record<Kind, number> = { installapp: t0 + FIRST_MS, notifyme: t0 + FIRST_MS };
    let active: Kind | null = null;
    let closedAt = 0;
    const tick = () => {
      const open = nav.get().sheets.some(r => !r.leaving && r.name === active);
      if (active && !open) { due[active] = Date.now() + LOOP_MS; closedAt = Date.now(); active = null; }
      if (active) return;
      const now = Date.now();
      const next = KINDS.find(k => now >= due[k] && eligible(k, ref.current));
      if (!next || now - closedAt < GAP_MS || !calm()) return;
      active = next;
      nav.sheet(next);
    };
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  return null;
}

function Hero({ icon, tone }: { icon: IconName; tone: 'install' | 'notify' }) {
  return (
    <span className={`nag-hero ${tone}`} aria-hidden="true">
      <i /><i /><i />
      <span className="nag-logo"><LogoMark size={72} /></span>
      <span className="nag-badge"><Icon name={icon} size={20} sw={2.6} /></span>
    </span>
  );
}

export function InstallDialog({ close }: { params?: any; close: () => void }) {
  const s = usePwa();
  const [busy, setBusy] = useState(false);
  const wide = typeof window !== 'undefined' && window.matchMedia('(min-width: 1000px)').matches;

  // If the app gets installed while this is open (for example from the address bar), close quietly.
  useEffect(() => { if (s.installed) close(); }, [s.installed, close]);

  const install = async () => {
    setBusy(true);
    const ok = await promptInstall();
    setBusy(false);
    if (ok) toast.push({ title: 'BerreX installed', body: 'Open it from your home screen or apps list.', tone: 'ok', icon: 'check' });
    close();
  };

  return (
    <div className="dialog-body center nag">
      <Hero icon="down" tone="install" />
      <h2>Install BerreX</h2>
      <p>{wide ? 'Add BerreX to your computer for a faster, cleaner window with no browser bars.' : 'Add BerreX to your home screen for instant launch and full-screen charts.'}</p>
      <div className="gate-perks">
        <span><Icon name="check" size={14} sw={3} /> Opens in one tap, like a native app</span>
        <span><Icon name="check" size={14} sw={3} /> Full-screen charts, no browser bars</span>
        <span><Icon name="check" size={14} sw={3} /> Loads faster and stays signed in</span>
      </div>
      {s.install === 'ios' ? (
        <ol className="nag-steps">
          <li><b>1</b><span>Tap the <Icon name="share" size={16} sw={2.4} /> Share button in Safari</span></li>
          <li><b>2</b><span>Choose <em>Add to Home Screen</em></span></li>
          <li><b>3</b><span>Tap <em>Add</em> to finish</span></li>
        </ol>
      ) : (
        <Button full size="lg" icon="down" disabled={busy || s.install !== 'native'} onClick={install}>{busy ? 'Waiting for your answer…' : 'Install app'}</Button>
      )}
      <button className="al-later" onClick={close}>{s.install === 'ios' ? 'Got it' : 'Not now'}</button>
    </div>
  );
}

export function NotifyDialog({ close }: { params?: any; close: () => void }) {
  const s = usePwa();
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (s.notify === 'granted' || s.notify === 'denied' || s.notify === 'unsupported') close(); }, [s.notify, close]);

  const enable = async () => {
    setBusy(true);
    try {
      const res = await enableNotifications();
      if (res === 'granted') toast.push({ title: 'Notifications are on', body: 'Automated market signals and important event alerts can reach this device.', tone: 'ok', icon: 'bell' });
      else if (res === 'denied') toast.push({ title: 'Notifications are blocked', body: 'You can allow them later in your browser’s site settings.', tone: 'bad', icon: 'bell' });
    } catch (error) {
      toast.push({ title: 'Signal alerts could not be registered', body: error instanceof Error ? error.message : 'Please try again after refreshing BerreX.', tone: 'bad', icon: 'bell' });
    } finally {
      setBusy(false);
      close();
    }
  };

  return (
    <div className="dialog-body center nag">
      <Hero icon="bell" tone="notify" />
      <h2>Turn on notifications</h2>
      <p>Know the moment the market moves, even when BerreX is closed.</p>
      <div className="gate-perks">
        <span><Icon name="check" size={14} sw={3} /> Automatic BUY/SELL signals when a setup passes validation</span>
        <span><Icon name="check" size={14} sw={3} /> Entry, stop-loss, target and signal-expiry updates</span>
        <span><Icon name="check" size={14} sw={3} /> CPI, NFP, FOMC and other high-impact event checks</span>
      </div>
      <Button full size="lg" icon="bell" disabled={busy} onClick={enable}>{busy ? 'Waiting for your answer…' : 'Enable notifications'}</Button>
      <button className="al-later" onClick={close}>Not now</button>
    </div>
  );
}
