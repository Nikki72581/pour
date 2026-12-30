/* Pour service worker: makes the game load and play offline.
 *
 * How updates work: the page itself is fetched from the network first, so a
 * new deploy shows up on the next launch whenever you're online. Everything
 * else (scripts, styles, icons, fonts) is served from the cache straight
 * away and quietly refreshed in the background, so it's fast and current.
 * Bump VERSION to force every file to be fetched fresh.
 *
 * RELEASES: index.html loads every script and stylesheet with a ?v= number.
 * Raise that number (here and in index.html) whenever those files change, so
 * a new page can never run with an old cached script.
 */
const VERSION = 'v40';
const CACHE = `pour-${VERSION}`;
const CORE = [
  '/', '/index.html', '/move-home.js?v=40', '/web-limit.js?v=40', '/web-limit.css?v=40', '/badges/app-store.svg', '/badges/google-play.png', '/shared.css?v=40', '/style.css?v=40',
  '/shared.js?v=40', '/puzzle.js?v=40', '/rewards.js?v=40', '/themes.js?v=40', '/art.js?v=40', '/effects.js?v=40',
  '/sound.js?v=40', '/board.js?v=40', '/game.js?v=40', '/menu.js?v=40', '/menu.css?v=40', '/more-games.js?v=40', '/more-games.css?v=40', '/pwa.js?v=40',
  '/assets/garden/moss-shelf.webp', '/assets/garden/sprig.webp', '/assets/garden/daisy-cork.webp', '/assets/garden/neck-vine.webp',
  '/assets/classic/linen-shelf.webp', '/assets/classic/cork.webp', '/assets/classic/paper.webp',
  '/assets/candy/biscuit-shelf.webp', '/assets/candy/rainbow-lollipop.webp', '/assets/candy/candy-twist.webp',
  '/assets/neon/light-shelf.webp', '/assets/neon/orb-stopper.webp', '/assets/neon/tubes-pink.webp', '/assets/neon/tubes-cyan.webp',
  '/assets/twilight/stone-shelf.webp', '/assets/twilight/aurora.webp', '/assets/twilight/stars.webp', '/assets/twilight/dunes-dusk.webp', '/assets/twilight/dunes-night.webp',
  '/assets/cabin/walnut-shelf.webp', '/assets/cabin/acorn-stopper.webp', '/assets/cabin/twine.webp', '/assets/cabin/maple-shadow.webp',
  '/assets/winter/ice-shelf.webp', '/assets/winter/crystal-stopper.webp', '/assets/winter/snow-rim.webp', '/assets/winter/frost-shoulder.webp', '/assets/winter/frost-foot.webp', '/assets/winter/snowflakes.webp',
  '/assets/zen/sand-shelf.webp', '/assets/zen/pebble-stopper.webp', '/assets/zen/stone-collar.webp', '/assets/zen/stone-foot.webp', '/assets/zen/sand-rings.webp', '/assets/zen/end-pebbles.webp', '/assets/zen/bamboo-shadow.webp',
  '/manifest.webmanifest', '/favicon.svg', '/fonts/ManropeVariable.ttf',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png', '/icons/icon-round-512.png', '/icons/icon.webp', '/icons/favicon.png', '/icons/games/cozy-hill.webp',
  '/icons/games/untangle.webp', '/icons/games/sandfall.webp', '/icons/games/kindred.webp', '/icons/games/spheresweeper.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!sameOrigin && !isFont) return;
  if (sameOrigin && url.pathname === '/app-region.json') return; // where the player is now (web-limit.js): never an old answer

  // The page: network first, fall back to the cached copy when offline.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CACHE);
        cache.put('/index.html', fresh.clone());
        return fresh;
      } catch {
        return (await caches.match('/index.html')) || (await caches.match('/'));
      }
    })());
    return;
  }

  // Everything else: answer from the cache, refresh it in the background.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req);
    const refresh = fetch(req).then((res) => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    }).catch(() => cached);
    return cached || refresh;
  })());
});
