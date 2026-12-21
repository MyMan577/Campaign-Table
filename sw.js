// Campaign Table service worker: keeps the whole app on the device so it opens and works offline.
// Bump CACHE_NAME whenever a file changes, so installed copies pick up the new version.
const CACHE_NAME = 'campaign-table-v42';
const CORE_ASSETS = [
  './', './index.html', './manifest.json',
  './data/rules.json', './data/srd.json', './data/srd2.json', './data/vault.json',
  './fonts/fonts.css', './lib/cloud.js', './lib/google.js', './lib/tokens.js', './lib/props.js', './lib/world.js',
  './fonts/im-fell-english-sc-latin-400-normal.woff2',
  './fonts/alegreya-latin-700-normal.woff2', './fonts/alegreya-latin-800-normal.woff2',
  './fonts/alegreya-latin-ext-700-normal.woff2', './fonts/alegreya-latin-ext-800-normal.woff2',
  './fonts/alegreya-sans-latin-400-normal.woff2', './fonts/alegreya-sans-latin-500-normal.woff2', './fonts/alegreya-sans-latin-700-normal.woff2',
  './fonts/alegreya-sans-latin-ext-400-normal.woff2', './fonts/alegreya-sans-latin-ext-500-normal.woff2', './fonts/alegreya-sans-latin-ext-700-normal.woff2',
  './icons/icon-32.png', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'
];
// Loaded only when a feature needs them (Word, PDF, slides, table sharing); cached in the background after install.
const LATER_ASSETS = [
  './lib/jszip.min.js', './lib/mammoth.browser.min.js', './lib/pdf.min.js', './lib/pdf.worker.min.js',
  './google-relay.gs', './lib/pdf-lib.min.js', './lib/pptxgen.bundle.js', './lib/peerjs.min.js', './lib/firebase.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(CORE_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('campaign-table-') && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
    const c = await caches.open(CACHE_NAME);
    for (const u of LATER_ASSETS) { if (!(await c.match(u))) { try { await c.add(u); } catch (err) {} } }
  })());
});

// The page: network first (so a new version shows up when online), cached copy when offline.
// Everything else from this site: cached copy first, saved to the cache the first time it is fetched.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE_NAME).then(c => c.put('./index.html', copy)); }
      return r;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copy)); }
    return r;
  })));
});
