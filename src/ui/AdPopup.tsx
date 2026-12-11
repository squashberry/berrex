import { useEffect, useRef, useState } from 'react';
import { nav, useNav } from '../store/nav';
import { demo } from '../store/demo';
import { usePlan } from '../engine/plans';
import { Icon } from '../lib/icons';
import { AdSlot, zoneEnabled } from './AdSlot';

/**
 * Random popup ad.
 *
 * It opens now and then when the user enters a new page or does something
 * (opens a trade, places an order). Timing is random on purpose, but bounded:
 * a grace period after launch, a random cooldown between popups, a cap per
 * session, and never on top of checkout, a dialog, or another sheet.
 * Sometimes it holds two ads stacked (needs the popup2 zone).
 * The cancel button counts 3-2-1 before it works.
 */

const GRACE_MS = 45_000;
const COOLDOWN_MS: [number, number] = [75_000, 180_000];
const MAX_PER_SESSION = 6;
const COUNTDOWN = 3;
const TWO_ADS_CHANCE = 0.4;
const NEW_PAGE_CHANCE = 0.3;
const ACTIVITY_CHANCE = 0.25;
/** Pages and sheets where a popup would get in the way of paying or trading. */
const BLOCKED_PAGES = new Set(['plans']);
const BLOCKED_SHEETS = new Set(['subscribe', 'currency', 'confirm', 'success', 'dorder', 'review']);
/** If no ad has rendered after this long, skip the popup rather than show an empty box. */
const EMPTY_CHECK_MS = 4_000;

const started = Date.now();
let shown = 0;
let nextAllowed = started + GRACE_MS;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function AdPopup() {
  const plan = usePlan();
  const n = useNav();
  const [open, setOpen] = useState<null | { two: boolean }>(null);
  const timer = useRef<number | undefined>(undefined);

  const enabled = plan === 'free' && zoneEnabled('popup');

  // What counts as "entering a new page": the tab, mode or page stack changing.
  const live = n.stack.filter(r => !r.leaving);
  const pageSig = `${n.mode}|${n.tabs[n.mode]}|${live.length}|${live.at(-1)?.name ?? ''}`;

  const roll = (chance: number) => {
    if (!enabled || open || shown >= MAX_PER_SESSION || Date.now() < nextAllowed) return;
    if (Math.random() > chance) return;
    window.clearTimeout(timer.current);
    // Show a moment after the tap, not under the finger, and re-check the screen first.
    timer.current = window.setTimeout(() => {
      const s = nav.get();
      const top = s.stack.filter(r => !r.leaving).at(-1);
      const sheets = s.sheets.filter(r => !r.leaving);
      if (s.fx || document.visibilityState !== 'visible') return;
      if (top && BLOCKED_PAGES.has(top.name)) return;
      if (sheets.some(r => BLOCKED_SHEETS.has(r.name))) return;
      if (sheets.length) return;
      setOpen({ two: zoneEnabled('popup2') && Math.random() < TWO_ADS_CHANCE });
    }, rand(700, 1500));
  };

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    roll(NEW_PAGE_CHANCE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageSig]);

  // Activity: a demo order placed or a trade closed.
  const d = demo.use();
  const activity = d.positions.length + d.history.length + d.pending.length;
  const lastActivity = useRef(activity);
  useEffect(() => {
    if (activity !== lastActivity.current) { lastActivity.current = activity; roll(ACTIVITY_CHANCE); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!open) return null;
  return <PopupCard two={open.two} onClose={(counted) => {
    if (counted) { shown++; nextAllowed = Date.now() + rand(...COOLDOWN_MS); }
    setOpen(null);
  }} />;
}

function PopupCard({ two, onClose }: { two: boolean; onClose: (counted: boolean) => void }) {
  const [left, setLeft] = useState(COUNTDOWN);
  const cardRef = useRef<HTMLDivElement>(null);
  const done = left <= 0;

  useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => setLeft(v => v - 1), 1000);
    return () => window.clearTimeout(t);
  }, [left]);

  // No ad filled in: close quietly without using up the cooldown.
  useEffect(() => {
    const t = window.setTimeout(() => {
      const filled = cardRef.current?.querySelector('.ad-slot-frame iframe, .ad-slot-frame img, .ad-slot-frame ins, .ad-slot-frame a');
      if (!filled) onClose(false);
    }, EMPTY_CHECK_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!done) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(true); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  return (
    <div className="ad-pop" role="dialog" aria-modal="true" aria-label="Advertisement">
      <div className="ad-pop-backdrop" onClick={() => done && onClose(true)} />
      <div className="ad-pop-card" ref={cardRef}>
        <button
          className={`ad-pop-close ${done ? 'ready' : ''}`}
          disabled={!done}
          onClick={() => onClose(true)}
          aria-label={done ? 'Close ad' : `Close available in ${left} seconds`}
        >
          {done ? <Icon name="x" size={18} sw={2.8} /> : <b key={left}>{left}</b>}
          {!done && <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" /></svg>}
        </button>
        <div className="ad-pop-body">
          <AdSlot slot="popup" />
          {two && <AdSlot slot="popup2" />}
        </div>
        <button className="ad-pop-remove" onClick={() => { onClose(true); nav.push('plans'); }}>
          <Icon name="star" size={15} fill="currentColor" /> Go Pro to remove ads
        </button>
      </div>
    </div>
  );
}
