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
