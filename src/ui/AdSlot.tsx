import { useEffect } from 'react';

type AdSlotName = 'home' | 'markets';

const env = import.meta.env as unknown as Record<string, string | undefined>;
const AD_CONFIG: Record<AdSlotName, { scriptUrl?: string; containerId?: string }> = {
  home: {
    scriptUrl: env.VITE_ADSTERRA_HOME_SCRIPT_URL,
    containerId: env.VITE_ADSTERRA_HOME_CONTAINER_ID,
  },
  // Reuse the same Adsterra zone on the Markets page. The app mounts one tab
  // at a time, so this container ID is not duplicated in the live DOM.
  markets: {
    scriptUrl: env.VITE_ADSTERRA_HOME_SCRIPT_URL,
    containerId: env.VITE_ADSTERRA_HOME_CONTAINER_ID,
  },
};

/**
 * Adsterra Native Banner mount point.
 * It stays hidden until its script URL and container ID are configured.
 */
export function AdSlot({ slot }: { slot: AdSlotName }) {
  const config = AD_CONFIG[slot];
  const scriptUrl = config.scriptUrl?.trim() || '';
  const containerId = config.containerId?.trim() || '';
  const validScriptUrl = scriptUrl.startsWith('https://') || scriptUrl.startsWith('http://') || scriptUrl.startsWith('//');
  const enabled = Boolean(scriptUrl && containerId && validScriptUrl);

  useEffect(() => {
    if (!enabled) return;
    const host = document.getElementById(containerId);
    if (!host) return;

    // Match Adsterra's supplied embed order: script first, then container.
    const script = document.createElement('script');
    script.async = true;
    script.setAttribute('fetchpriority', 'high');
    script.src = scriptUrl.startsWith('//') ? 'https:' + scriptUrl : scriptUrl;
    script.setAttribute('data-cfasync', 'false');
    script.dataset.berrexAdsterra = slot;
    host.before(script);

    return () => {
      script.remove();
      host.replaceChildren();
    };
  }, [containerId, enabled, scriptUrl, slot]);

  if (!enabled) return null;

  return (
    <aside className="ad-slot" aria-label="Advertisement" data-ad-slot={slot}>
      <small className="ad-slot-label">Sponsored</small>
      <div id={containerId} className="ad-slot-frame" />
    </aside>
  );
}
