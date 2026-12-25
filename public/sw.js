/* Kade POS service worker: makes the whole app work with no internet.
 *
 * The app is a static export, so every page, script, font and icon is a file
 * in out/. After `next build`, scripts/generate-sw.mjs writes the list of
 * those files (and a version hash) into the copy of this file in out/.
 *
 * - Install: download every app file into the cache.
 * - Fetch: answer from the cache first, fall back to the network.
 * - New version: a new hash means a new cache; old caches are deleted.
 *
 * Shop data is NOT here: it lives in IndexedDB and never leaves the device.
 */
const VERSION = "kade-dev";
const PRECACHE = [];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => Promise.allSettled(PRECACHE.map((url) => cache.add(url)))).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("kade-") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function pageKey(url) {
  // /bills/view/?id=... and /pos -> the page's index.html
  let path = url.pathname;
  if (!path.endsWith("/") && !/\.[a-z0-9]+$/i.test(path)) path += "/";
  return path;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      caches
        .match(pageKey(url), { ignoreSearch: true })
        .then((hit) => hit || fetch(req))
        .catch(() => caches.match("/pos/").then((hit) => hit || new Response("Offline", { status: 503 }))),
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: url.pathname.endsWith(".txt") }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === "basic") {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
