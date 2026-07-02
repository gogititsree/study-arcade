/* Service worker — caches the app shell + CDN libraries so Study Arcade
   works offline after the first visit. Wikipedia augmentation still
   needs a connection; everything else runs locally. */
const CACHE = "study-arcade-v3";
const SHELL = [
  ".", "index.html", "css/styles.css",
  "js/app.js", "js/extract.js", "js/augment.js", "js/ai.js", "js/games.js",
  "favicon.svg", "manifest.webmanifest", "sample-study-guide.txt",
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/dexie/3.2.4/dexie.min.js"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (url.hostname.endsWith("wikipedia.org")) return; // always live
  e.respondWith(
    caches.match(e.request).then(hit => hit ||
      fetch(e.request).then(res => {
        if (res.ok && (url.origin === location.origin || url.hostname === "cdnjs.cloudflare.com" || url.hostname.includes("fonts."))) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      })
    ).catch(() => caches.match("index.html"))
  );
});
