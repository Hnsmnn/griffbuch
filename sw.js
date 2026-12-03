// Griffbuch offline support.
// App files: network first (so updates arrive automatically), cache as fallback when offline.
// Fonts: cache first.
// The real app and the test copy share one origin, so each cache name carries its scope
// and a service worker only ever clears its own old caches.
const SCOPE = self.registration.scope;
const CACHE = 'griffbuch-v11@' + SCOPE;
const ASSETS = [
  './', './index.html', './css/app.css',
  './js/i18n.js', './js/core.js', './js/icon.js', './js/logbook.js', './js/plan.js', './js/wizard.js', './js/flex.js', './js/season.js', './js/app.js',
  './manifest.webmanifest', './manifest-test.webmanifest',
  './icon.svg', './icon-192.png', './icon-512.png', './apple-touch-icon.png',
  './icon-dev.svg', './icon-192-dev.png', './icon-512-dev.png', './apple-touch-icon-dev.png'
];
const NETWORK_TIMEOUT = 3500;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  const legacy = /griffbuch-test/.test(SCOPE) ? null : 'griffbuch-v1';
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => (k.endsWith('@' + SCOPE) && k !== CACHE && k !== ICON_PREF) || k === legacy).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(r => { clearTimeout(t); resolve(r); }, e => { clearTimeout(t); reject(e); });
  });
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  const network = fetch(request).then(res => {
    if (res && res.ok) cache.put(request, res.clone());
    return res;
  });
  try {
    return await withTimeout(network, NETWORK_TIMEOUT);
  } catch (e) {
    const hit = await cache.match(request, { ignoreSearch: true }) ||
      (request.mode === 'navigate' ? await cache.match('./index.html') : null);
    if (hit) return hit;
    return network;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
  return res;
}

/* App icon chosen in the settings (js/icon.js stores { shape, hex } here). The manifest keeps its address, which Chrome
   needs to update an installed app; only its icons change, to the matching files in icons/. */
const ICON_PREF = 'edgework-icon@' + SCOPE;
const MANIFESTS = ['manifest.webmanifest', 'manifest-test.webmanifest'].map(f => SCOPE + f);
async function manifestWithIcon(request) {
  const res = await networkFirst(request);
  let choice = null;
  try { const hit = await (await caches.open(ICON_PREF)).match('choice'); if (hit) choice = await hit.json(); } catch (e) { }
  if (!res || !res.ok || !choice || !/^[a-z]+$/.test(choice.shape) || !/^[0-9a-f]{6}$/.test(choice.hex)) return res;
  try {
    const m = await res.clone().json(), base = `icons/${choice.shape}-${choice.hex}`;
    m.icons = [
      { src: `${base}-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `${base}-512.png`, sizes: '512x512', type: 'image/png' },
      { src: `${base}-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ];
    m.theme_color = '#' + choice.hex.toUpperCase();
    return new Response(JSON.stringify(m), { headers: { 'Content-Type': 'application/manifest+json' } });
  } catch (e) { return res; }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (MANIFESTS.includes(url.origin + url.pathname)) {
    event.respondWith(manifestWithIcon(req));
  } else if (url.origin === self.location.origin && url.href.startsWith(SCOPE)) {
    event.respondWith(networkFirst(req));
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(req));
  }
});
