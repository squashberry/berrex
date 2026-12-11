import { useEffect, useRef } from 'react';
import { nav } from '../store/nav';
import { usePlan, type PlanId } from '../engine/plans';

/**
 * Ad zones. Each zone is its own Adsterra Native Banner (own script URL and
 * own container id), configured with VITE_ADSTERRA_<ZONE>_SCRIPT_URL and
 * VITE_ADSTERRA_<ZONE>_CONTAINER_ID. A zone with no config renders nothing.
 *   home    - Home feed banner
 *   markets - Markets feed banner (separate zone from home)
 *   popup   - first ad inside the random popup
 *   popup2  - optional second ad stacked under it in the popup
 */
export type AdZone = 'home' | 'markets' | 'popup' | 'popup2';

const env = import.meta.env as unknown as Record<string, string | undefined>;
function readZone(key: string) {
  const script = env[`VITE_ADSTERRA_${key}_SCRIPT_URL`]?.trim() || '';
  const id = env[`VITE_ADSTERRA_${key}_CONTAINER_ID`]?.trim() || '';
  const valid = script.startsWith('https://') || script.startsWith('http://') || script.startsWith('//');
  return { script, id, ok: Boolean(script && id && valid) };
}
const HOME = readZone('HOME');
/**
 * A zone with no variables of its own reuses the Home zone's script and
 * container. Those copies run inside their own iframe, which gives each one a
 * separate page context, so the same zone code can sit in several places at
 * once without clashing on the container id, and each placement asks the
 * network for its own ad. Home itself loads directly, as before.
 */
function resolveZone(key: string, own: boolean) {
  const mine = readZone(key);
  if (mine.ok || !own) return { ...mine, iframe: false };
  return { ...HOME, iframe: HOME.ok };
}
const ZONES: Record<AdZone, ReturnType<typeof readZone> & { iframe: boolean }> = {
  home: { ...HOME, iframe: false },
  markets: resolveZone('MARKETS', true),
  popup: resolveZone('POPUP', true),
  popup2: resolveZone('POPUP2', true),
};
export const zoneEnabled = (z: AdZone) => ZONES[z].ok;

/** True once an ad has actually rendered in a placement (direct or inside its iframe). */
export function adFilled(root: ParentNode | null | undefined) {
  const sel = 'iframe, img, ins, a';
  const frames = root?.querySelectorAll<HTMLElement>('.ad-slot-frame');
  if (!frames) return false;
  for (const f of frames) {
    const inner = f.querySelector<HTMLIFrameElement>('iframe[data-berrex-zone]');
    if (inner) {
      try { if (inner.contentDocument?.body.querySelector(sel)) return true; } catch { /* ignore */ }
    } else if (f.querySelector(sel)) return true;
  }
  return false;
}

/** Header shared by every ad card: a clear "Sponsored" tag and a way to remove ads. */
function createHeader() {
  const head = document.createElement('div');
  head.className = 'ad-slot-head';
  const label = document.createElement('small');
  label.className = 'ad-slot-label';
  label.textContent = 'Sponsored';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'ad-remove';
  remove.textContent = 'Remove ads';
  remove.hidden = currentPlan !== 'free';
  remove.addEventListener('click', () => nav.push('plans'));
  head.append(label, remove);
  return head;
}
/** Free plan only: paid plans never need the upsell link. */
let currentPlan: PlanId = 'free';
function syncRemoveLinks(plan: PlanId) {
  currentPlan = plan;
  const roots: (HTMLElement | null)[] = [...placements.values(), ...liveIframes, shared300Placement];
  roots.forEach(r => { const b = r?.querySelector<HTMLButtonElement>('.ad-remove'); if (b) b.hidden = plan !== 'free'; });
}

// BerreX is a single-page app, so each zone's script and container are created
// once and then moved between screens. Removing and recreating a zone script on
// every navigation can leave the network's script state stale and stop the
// banner from rendering. Off-screen zones are parked, never destroyed.
const placements = new Map<AdZone, HTMLElement>();
const liveIframes = new Set<HTMLElement>();
let parkingNode: HTMLDivElement | null = null;

function getParkingNode() {
  if (parkingNode?.isConnected) return parkingNode;

  parkingNode = document.createElement('div');
  parkingNode.setAttribute('aria-hidden', 'true');
  parkingNode.dataset.berrexAdParking = 'true';
  Object.assign(parkingNode.style, {
    position: 'fixed',
    left: '-10000px',
    top: '0',
    width: '1px',
    height: '1px',
    overflow: 'hidden',
    visibility: 'hidden',
    pointerEvents: 'none',
  });
  document.body.appendChild(parkingNode);
  return parkingNode;
}

function createPlacement(zone: AdZone) {
  const cfg = ZONES[zone];
  const aside = document.createElement('aside');
  aside.className = 'ad-slot';
  aside.setAttribute('aria-label', 'Advertisement');
  aside.dataset.adSlot = zone;

  // Keep Adsterra's supplied order: script immediately before its container.
  const script = document.createElement('script');
  script.async = true;
  script.setAttribute('fetchpriority', 'high');
  script.src = cfg.script.startsWith('//') ? 'https:' + cfg.script : cfg.script;
  script.setAttribute('data-cfasync', 'false');
  script.dataset.berrexAdsterra = zone;

  const frame = document.createElement('div');
  frame.id = cfg.id;
  frame.className = 'ad-slot-frame';

  aside.append(createHeader(), script, frame);
  return aside;
}

const esc = (v: string) => v.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/** One placement that runs the zone code inside its own iframe document. */
function createIframePlacement(zone: AdZone) {
  const cfg = ZONES[zone];
  const aside = document.createElement('aside');
  aside.className = 'ad-slot';
  aside.setAttribute('aria-label', 'Advertisement');
  aside.dataset.adSlot = zone;
  aside.dataset.mode = 'iframe';

  const frame = document.createElement('div');
  frame.className = 'ad-slot-frame';
  const src = cfg.script.startsWith('//') ? 'https:' + cfg.script : cfg.script;
  const iframe = document.createElement('iframe');
  iframe.dataset.berrexZone = zone;
  iframe.title = 'Advertisement';
  iframe.loading = 'eager';
  iframe.scrolling = 'no';
  iframe.style.cssText = 'width:100%;height:90px;border:0;display:block;background:transparent';
  iframe.srcdoc =
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<base target="_blank"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}</style></head><body>' +
    `<script async data-cfasync="false" src="${esc(src)}"></script><div id="${esc(cfg.id)}"></div></body></html>`;
  frame.appendChild(iframe);
  aside.append(createHeader(), frame);

  // Fit the iframe to whatever the network renders, and flag the card once filled.
  const tick = () => {
    try {
      const doc = iframe.contentDocument;
      if (!doc?.body) return;
      if (doc.body.querySelector('iframe, img, ins, a')) {
        aside.dataset.filled = '1';
        const h = Math.ceil(Math.max(doc.body.scrollHeight, doc.documentElement.scrollHeight));
        if (h > 20 && Math.abs(h - iframe.offsetHeight) > 1) iframe.style.height = Math.min(h, 480) + 'px';
      }
    } catch { /* cross-origin content: leave as is */ }
  };
  const timer = window.setInterval(tick, 500);
  return { aside, stop: () => window.clearInterval(timer) };
}

export function AdSlot({ slot }: { slot: AdZone }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const plan = usePlan();
  useEffect(() => { syncRemoveLinks(plan); }, [plan]);

  useEffect(() => {
    const host = hostRef.current;
    if (!ZONES[slot].ok || !host) return;

    if (ZONES[slot].iframe) {
      // A fresh iframe per mount: moving an iframe in the DOM reloads it anyway,
      // so each visit or popup asks the network for its own ad.
      const { aside, stop } = createIframePlacement(slot);
      liveIframes.add(aside);
      host.appendChild(aside);
      return () => { stop(); liveIframes.delete(aside); aside.remove(); };
    }

    let placement = placements.get(slot);
    if (!placement) {
      placement = createPlacement(slot);
      placements.set(slot, placement);
    }

    // Move the existing zone and its rendered creative into the active screen.
    host.appendChild(placement);

    return () => {
      // Park it in the live document instead of destroying the zone. This
      // keeps the container discoverable if Adsterra is still loading.
      if (placement.parentElement === host) {
        getParkingNode().appendChild(placement);
      }
    };
  }, [slot]);

  if (!ZONES[slot].ok) return null;

  return <div ref={hostRef} className="ad-slot-anchor" />;
}

type DisplayAtOptions = {
  key: string;
  format: 'iframe';
  height: number;
  width: number;
  params: Record<string, never>;
};

const DISPLAY_300_KEY = 'bd15d4affc7a160a67837c14752d68a5';
const DISPLAY_300_SCRIPT = 'https://bauval.org/22/bd15d4affc7a160a67837c14752d68a5';

let shared300Placement: HTMLElement | null = null;
let shared300Frame: HTMLDivElement | null = null;
let shared300ScriptStarted = false;
let shared300Parking: HTMLDivElement | null = null;

function get300ParkingNode() {
  if (shared300Parking?.isConnected) return shared300Parking;

  shared300Parking = document.createElement('div');
  shared300Parking.dataset.berrexAdParking = '300x250';
  Object.assign(shared300Parking.style, {
    position: 'fixed',
    left: '-10000px',
    top: '0',
    width: '1px',
    height: '1px',
    overflow: 'hidden',
    visibility: 'hidden',
    pointerEvents: 'none',
  });
  document.body.appendChild(shared300Parking);
  return shared300Parking;
}

function create300Placement() {
  const aside = document.createElement('aside');
  aside.className = 'ad-slot ad-slot-display-300';
  aside.setAttribute('aria-label', 'Advertisement');
  aside.dataset.adSlot = 'display-300x250';

  const frame = document.createElement('div');
  frame.className = 'adsterra-300x250-frame';

  aside.append(createHeader(), frame);
  return { aside, frame };
}

/**
 * A single 300x250 Adsterra iframe unit placed lower in the Home feed.
 * Its DOM and loaded creative are parked, not destroyed, when navigating
 * away, so tab changes do not repeatedly execute the same zone script.
 */
export function Adsterra300x250() {
  const hostRef = useRef<HTMLDivElement>(null);
  const plan = usePlan();
  useEffect(() => { syncRemoveLinks(plan); }, [plan]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    if (!shared300Placement || !shared300Frame) {
      const created = create300Placement();
      shared300Placement = created.aside;
      shared300Frame = created.frame;
    }

    host.appendChild(shared300Placement);

    if (!shared300ScriptStarted) {
      const atOptions: DisplayAtOptions = {
        key: DISPLAY_300_KEY,
        format: 'iframe',
        height: 250,
        width: 300,
        params: {},
      };
      (window as Window & { atOptions?: DisplayAtOptions }).atOptions = atOptions;

      const script = document.createElement('script');
      script.async = false;
      script.setAttribute('data-cfasync', 'false');
      script.src = DISPLAY_300_SCRIPT;
      shared300Frame.appendChild(script);
      shared300ScriptStarted = true;
    }

    return () => {
      if (shared300Placement?.parentElement === host) {
        get300ParkingNode().appendChild(shared300Placement);
      }
    };
  }, []);

  return <div ref={hostRef} className="ad-slot-anchor adsterra-300x250-anchor" />;
}
