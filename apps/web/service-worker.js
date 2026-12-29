// Dayferry's service worker: keeps the app's own files on the device, so that it opens without a
// connection. The board's data is kept by the app itself (src/device.ts), not here, and every
// request to the API passes through untouched: signing in, loading, saving.
//
// The build (vite.config.ts) puts in the files to keep and a version that changes with them.

const VERSION = '__DAYFERRY_VERSION__';
const FILES = __DAYFERRY_FILES__;
const CACHE = `my2do-${VERSION}`;
/** The page itself, kept under one name whatever address opened it: the app has one page. */
const PAGE = '/index.html';
/** How long to wait for the page from the server before showing the one kept here. */
const PAGE_WAIT_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

// A new version takes over at once, and the files of older ones go.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('my2do-') && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Shared text stays in a local fragment, never in a request URL.
  if (request.method === 'POST' && request.url === self.location.origin + '/capture') {
    event.respondWith(
      request.formData().then((data) => {
        const query = new self.URLSearchParams();
        for (const key of ['title', 'text', 'url']) query.set(key, String(data.get(key) ?? ''));
        return Response.redirect(self.location.origin + '/capture#' + query, 303);
      }),
    );
    return;
  }
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') event.respondWith(page(event));
  // Built files have their contents' hash in their names, so a kept one is never out of date.
  else if (url.pathname.startsWith('/assets/')) event.respondWith(keptFirst(request));
  else if (FILES.includes(url.pathname)) event.respondWith(serverFirst(request));
});

/** Stores a good answer from the server under `key`. */
async function keep(key, response) {
  if (!response.ok || response.type !== 'basic') return;
  const cache = await caches.open(CACHE);
  await cache.put(key, response);
}

/**
 * The page: from the server, so a new version shows at once, unless it is out of reach or slow
 * to answer; then the one kept from the last visit.
 */
async function page(event) {
  const fromServer = fetch(event.request).then((response) => {
    event.waitUntil(keep(PAGE, response.clone()));
    return response;
  });
  const kept = await caches.match(PAGE);
  if (!kept) return fromServer;
  const slow = new Promise((resolve) => setTimeout(() => resolve(kept), PAGE_WAIT_MS));
  return Promise.race([fromServer.catch(() => kept), slow]);
}

async function keptFirst(request) {
  const kept = await caches.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  await keep(request, response.clone());
  return response;
}

async function serverFirst(request) {
  try {
    const response = await fetch(request);
    await keep(request, response.clone());
    return response;
  } catch (err) {
    const kept = await caches.match(request);
    if (kept) return kept;
    throw err;
  }
}
