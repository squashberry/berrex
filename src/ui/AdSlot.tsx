import { useEffect, useRef } from 'react';

type AdSlotName = 'home' | 'markets';

const env = import.meta.env as unknown as Record<string, string | undefined>;
const SCRIPT_URL = env.VITE_ADSTERRA_HOME_SCRIPT_URL?.trim() || '';
const CONTAINER_ID = env.VITE_ADSTERRA_HOME_CONTAINER_ID?.trim() || '';
const VALID_SCRIPT_URL =
  SCRIPT_URL.startsWith('https://') ||
  SCRIPT_URL.startsWith('http://') ||
  SCRIPT_URL.startsWith('//');
const ENABLED = Boolean(SCRIPT_URL && CONTAINER_ID && VALID_SCRIPT_URL);

// BerreX is a single-page app: Home and Markets are mounted one at a time.
// Keep one Adsterra zone/container alive and move it between those screens.
// Removing/recreating the same zone script on every tab switch can leave the
// network's script state stale and stop the banner from rendering.
let sharedPlacement: HTMLElement | null = null;
let sharedConfigKey: string | null = null;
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

function createPlacement(slot: AdSlotName) {
  const aside = document.createElement('aside');
  aside.className = 'ad-slot';
  aside.setAttribute('aria-label', 'Advertisement');
  aside.dataset.adSlot = slot;

  const label = document.createElement('small');
  label.className = 'ad-slot-label';
  label.textContent = 'Sponsored';

  // Keep Adsterra's supplied order: script immediately before its container.
  const script = document.createElement('script');
  script.async = true;
  script.setAttribute('fetchpriority', 'high');
  script.src = SCRIPT_URL.startsWith('//') ? 'https:' + SCRIPT_URL : SCRIPT_URL;
  script.setAttribute('data-cfasync', 'false');
  script.dataset.berrexAdsterra = slot;

  const frame = document.createElement('div');
  frame.id = CONTAINER_ID;
  frame.className = 'ad-slot-frame';

  aside.append(label, script, frame);
  return aside;
}

export function AdSlot({ slot }: { slot: AdSlotName }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!ENABLED || !host) return;

    const configKey = SCRIPT_URL + '|' + CONTAINER_ID;
    if (!sharedPlacement || sharedConfigKey !== configKey) {
      sharedPlacement?.remove();
      sharedPlacement = createPlacement(slot);
      sharedConfigKey = configKey;
    }

    sharedPlacement.dataset.adSlot = slot;
    const script = sharedPlacement.querySelector<HTMLScriptElement>('script');
    if (script) script.dataset.berrexAdsterra = slot;

    // Move the existing zone and its rendered creative into the active tab.
    host.appendChild(sharedPlacement);

    return () => {
      // Park it in the live document instead of destroying the zone. This
      // keeps the container discoverable if Adsterra is still loading.
      if (sharedPlacement?.parentElement === host) {
        getParkingNode().appendChild(sharedPlacement);
      }
    };
  }, [slot]);

  if (!ENABLED) return null;

  // display: contents lets the injected ad retain its normal page-flow position.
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

  const label = document.createElement('small');
  label.className = 'ad-slot-label';
  label.textContent = 'Sponsored';

  const frame = document.createElement('div');
  frame.className = 'adsterra-300x250-frame';

  aside.append(label, frame);
  return { aside, frame };
}

/**
 * A single 300x250 Adsterra iframe unit placed lower in the Home feed.
 * Its DOM and loaded creative are parked, not destroyed, when navigating
 * away, so tab changes do not repeatedly execute the same zone script.
 */
export function Adsterra300x250() {
  const hostRef = useRef<HTMLDivElement>(null);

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
