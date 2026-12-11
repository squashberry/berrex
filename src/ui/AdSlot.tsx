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
const ZONES: Record<AdZone, ReturnType<typeof readZone>> = {
  home: readZone('HOME'),
  markets: readZone('MARKETS'),
  popup: readZone('POPUP'),
  popup2: readZone('POPUP2'),
};
export const zoneEnabled = (z: AdZone) => ZONES[z].ok;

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
  const roots: (HTMLElement | null)[] = [...placements.values(), shared300Placement];
  roots.forEach(r => { const b = r?.querySelector<HTMLButtonElement>('.ad-remove'); if (b) b.hidden = plan !== 'free'; });
}

// BerreX is a single-page app, so each zone's script and container are created
// once and then moved between screens. Removing and recreating a zone script on
// every navigation can leave the network's script state stale and stop the
// banner from rendering. Off-screen zones are parked, never destroyed.
const placements = new Map<AdZone, HTMLElement>();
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

export function AdSlot({ slot }: { slot: AdZone }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const plan = usePlan();
  useEffect(() => { syncRemoveLinks(plan); }, [plan]);

  useEffect(() => {
    const host = hostRef.current;
    if (!ZONES[slot].ok || !host) return;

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
