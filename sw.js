// FirstLink Register service worker: lets the installed app open without a
// connection. Strategy for this site's own files: try the network first (so
// updates arrive as soon as she is online), fall back to the saved copy when
// offline. Other sites (Firebase, Google Fonts) are not intercepted, except
// fonts, which are cached after first use. Register data is NOT stored here;
// Firebase keeps its own offline copy.
const VERSION = "__BUILD_ID__";
const CACHE = "firstlink-app-" + VERSION;
const FONT_CACHE = "firstlink-fonts";
const SHELL = ["./", "./index.html", "./assets/app.js", "./assets/app.css", "./logo.jpeg",
  "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("firstlink-app-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(caches.open(FONT_CACHE).then(async cache => {
      const hit = await cache.match(request);
      if (hit) return hit;
      const res = await fetch(request);
      if (res.ok || res.type === "opaque") cache.put(request, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(request);
      if (res.ok) cache.put(request, res.clone());
      return res;
    } catch {
      const hit = await cache.match(request, { ignoreSearch: true });
      if (hit) return hit;
      if (request.mode === "navigate") return (await cache.match("./index.html")) || Response.error();
      return Response.error();
    }
  })());
});
