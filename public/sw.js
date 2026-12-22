// The app's own files are served from the cache (refreshed in the background), so a relaunch paints at once instead of
// waiting on the network. API responses always go to the network; the cache is only their offline fallback.
const SHELL = 'shell-v12';
const FILES = ['/', '/app.js', '/icons-data.js', '/style.css', '/manifest.json', '/favicon.svg', '/vendor/leaflet.js', '/vendor/leaflet.css'];
// a redirected response is the login page standing in for a signed-out request: never cache it as the app
const good = (r) => r.ok && !r.redirected;
// Typing-as-you-go and one-off answers (a search per keystroke, a plan per place and minute) would only pile up in the offline cache
const NO_STORE = /^\/api\/(suggest|place|plan)$/;
const put = (store, req, r) => { if (good(r)) { const copy = r.clone(); caches.open(store).then((c) => c.put(req, copy)); } return r; };
self.addEventListener('install', (e) => e.waitUntil(Promise.all(FILES.map((f) => fetch(f).then((r) => put(SHELL, f, r)).catch(() => {}))).then(() => self.skipWaiting())));
// drop the caches of older versions, and the searches and plans older versions kept
const prune = () => caches.open('api').then((c) => c.keys().then((rs) => Promise.all(rs.filter((r) => NO_STORE.test(new URL(r.url).pathname)).map((r) => c.delete(r)))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL && k !== 'api' && k !== 'meta').map((k) => caches.delete(k)))).then(prune).catch(() => {}).then(() => clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Cache first for the app shell. Signed out, the cached page still loads, its first API call gets a 401 and sends you to /login;
  // a signed-out refresh is a redirect to /login, which is never cached (see good).
  if (FILES.includes(url.pathname)) {
    const fresh = fetch(e.request).then((r) => put(SHELL, url.pathname, r));
    e.waitUntil(fresh.catch(() => {}));
    e.respondWith(caches.match(url.pathname).then((hit) => hit || fresh));
    return;
  }
  // other page loads (the login page) go straight to the network while online
  if (e.request.mode === 'navigate' && navigator.onLine) return;
  const isApi = url.pathname.startsWith('/api/');
  // Network first for everything (always fresh when online); the cache is only the offline fallback.
  // A cached API answer says so (x-cached; its Date header is when it was fetched), so the app shows its age instead of "Updated just now".
  const store = isApi ? 'api' : SHELL;
  const tag = (hit) => { if (!hit || !isApi) return hit; const h = new Headers(hit.headers); h.set('x-cached', '1'); return new Response(hit.body, { status: hit.status, headers: h }); };
  e.respondWith(fetch(e.request).then((r) => (NO_STORE.test(url.pathname) ? r : put(store, e.request, r))).catch(() => caches.match(e.request).then(tag)));
});

// A service-alert push adds one to the Home Screen icon's count (the app stores the count in the 'meta' cache and resets it when it loads alerts)
const bumpBadge = async () => {
  if (!self.navigator.setAppBadge) return;
  const c = await caches.open('meta'), n = (parseInt(await (await c.match('/badge'))?.text(), 10) || 0) + 1;
  await c.put('/badge', new Response(String(n)));
  await self.navigator.setAppBadge(n);
};
self.addEventListener('push', (e) => {
  const d = e.data ? e.data.json() : { title: 'Bus arriving', body: '' };
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title, { body: d.body, icon: '/icon-192.png', badge: '/icon-192.png', tag: d.tag || d.title, renotify: !!d.tag }),
    d.title.startsWith('Alert:') ? bumpBadge().catch(() => {}) : null,
  ]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus() : clients.openWindow('/'))));
});
