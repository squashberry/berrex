// Network-first service worker with Web Push delivery for BerreX automated signals.
const CACHE = 'berrex-v3';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
self.addEventListener('push', e => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch { data = { body: e.data ? e.data.text() : 'A new BerreX market update is available.' }; }
  const title = data.title || 'BerreX market signal';
  const options = { body: data.body || 'Open BerreX to view the latest market update.', icon: data.icon || new URL('icon-192.png', self.registration.scope).href, badge: data.badge || new URL('icon-192.png', self.registration.scope).href, tag: data.tag || 'berrex-market-update', renotify: true, data: data.data || { url: '/' } };
  e.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL(e.notification.data && e.notification.data.url || '/', self.registration.scope);
  if (target.origin !== self.location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async cs => {
    for (const client of cs) { if ('focus' in client) { if ('navigate' in client) await client.navigate(target.href); return client.focus(); } }
    return self.clients.openWindow(target.href);
  }));
});
