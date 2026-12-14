import { useSyncExternalStore } from 'react';

/**
 * Install and notification state for the reminder popups.
 * Imported from main.tsx so the browser's install event is captured
 * before React mounts (it can fire very early).
 */

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

const FLAG = 'berrex2:installed';
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
let snap = compute();

function readFlag() { try { return localStorage.getItem(FLAG) === '1'; } catch { return false; } }
function writeFlag() { try { localStorage.setItem(FLAG, '1'); } catch { /* storage unavailable */ } }

export function isStandalone(): boolean {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches || (navigator as any).standalone === true;
  } catch { return false; }
}
export function isIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export type PwaState = {
  installed: boolean;
  /** 'native' = the browser gave us an install prompt, 'ios' = needs Share > Add to Home Screen, 'none' = cannot install from here. */
  install: 'native' | 'ios' | 'none';
  notify: 'unsupported' | 'default' | 'granted' | 'denied';
};

function notifyState(): PwaState['notify'] {
  if (typeof Notification === 'undefined' || !('serviceWorker' in navigator)) return 'unsupported';
  return Notification.permission as PwaState['notify'];
}

function compute(): PwaState {
  const installed = isStandalone() || readFlag();
  const install: PwaState['install'] = installed ? 'none' : deferred ? 'native' : isIOS() ? 'ios' : 'none';
  return { installed, install, notify: notifyState() };
}

function emit() {
  const next = compute();
  if (next.installed === snap.installed && next.install === snap.install && next.notify === snap.notify) return;
  snap = next;
  listeners.forEach(l => l());
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e as InstallEvent; emit(); });
  window.addEventListener('appinstalled', () => { deferred = null; writeFlag(); emit(); });
  try { window.matchMedia('(display-mode: standalone)').addEventListener('change', () => { if (isStandalone()) writeFlag(); emit(); }); } catch { /* old browser */ }
  if (isStandalone()) writeFlag();
}

export const pwa = {
  get: () => snap,
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
  refresh: emit,
};
export function usePwa(): PwaState { return useSyncExternalStore(pwa.subscribe, pwa.get, pwa.get); }

/** Shows the browser's own install dialog. Returns whether the user accepted. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const ev = deferred;
  deferred = null; // a prompt event can be used once
  try {
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    if (outcome === 'accepted') writeFlag();
    return outcome === 'accepted';
  } catch { return false; } finally { emit(); }
}

/**
 * YOUR BACKEND GOES HERE: send the push subscription to your server.
 * Called once the user has allowed notifications and the service worker is ready.
 * Example: const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: VAPID_PUBLIC_KEY });
 *          await fetch('/api/push/subscribe', { method: 'POST', body: JSON.stringify(sub) });
 */
function decodeApplicationKey(value: string): Uint8Array { const base64=value.replace(/-/g,'+').replace(/_/g,'/'); const raw=atob(base64+'='.repeat((4-base64.length%4)%4)); return Uint8Array.from(raw,c=>c.charCodeAt(0)); }
async function subscribeForPush(reg: ServiceWorkerRegistration): Promise<void> {
  const configResponse=await fetch('/api/push/config',{headers:{Accept:'application/json'},cache:'no-store'});
  if(!configResponse.ok) throw new Error('BerreX push configuration is unavailable.');
  const config=await configResponse.json() as {publicKey?:string|null};
  if(!config.publicKey) throw new Error('BerreX push notifications are not configured yet.');
  let subscription=await reg.pushManager.getSubscription();
  if(!subscription) subscription=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeApplicationKey(config.publicKey) as BufferSource});
  const response=await fetch('/api/push/subscribe',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(subscription.toJSON())});
  if(!response.ok) throw new Error('BerreX could not register this device for signal notifications.');
}

/** Asks for notification permission. Returns the resulting permission. */
export async function enableNotifications(): Promise<PwaState['notify']> {
  if (notifyState() === 'unsupported') return 'unsupported';
  let result: NotificationPermission = Notification.permission;
  try { result = await Notification.requestPermission(); } catch { /* old callback-only API */ }
  if (result === 'granted') {
    try {
      const reg = await navigator.serviceWorker.ready;
      await subscribeForPush(reg);
      await reg.showNotification('BerreX notifications are on', { body: 'Automated market signals and important market updates can now reach this device.', icon: `${import.meta.env.BASE_URL}icon-192.png`, badge: `${import.meta.env.BASE_URL}icon-192.png`, tag: 'berrex-welcome' });
    } catch (error) { console.error('BerreX push registration failed', error); emit(); throw error; }
  }
  emit();
  return result as PwaState['notify'];
}

// Re-register an existing permission after the service worker becomes ready.
// This also repairs devices that granted permission before the push backend was connected.
if (typeof window !== 'undefined' && typeof Notification !== 'undefined' && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.ready.then(reg => subscribeForPush(reg)).catch(error => console.warn('BerreX push re-registration pending', error));
}
