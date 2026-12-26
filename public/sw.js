// Keeps the store installable and shows a helpful page without a connection.
// Prices, stock, bags and orders are never cached: a stale price is worse than no price.
const CACHE = "kurinji-v1";
const SHELL = ["/offline.html", "/brand/emblem.svg", "/icons/icon-192.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const { request } = e;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate") { e.respondWith(fetch(request).catch(() => caches.match("/offline.html"))); return; }
  if (url.origin === location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/brand/")))
    e.respondWith(caches.match(request).then(hit => hit || fetch(request).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(request, copy)); } return res; })));
});
