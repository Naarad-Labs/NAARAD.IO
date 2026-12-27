/* Naarad service worker.
 *
 * Static files are served cache-first and versioned by CACHE: bump VERSION
 * whenever the shell, a view module or a stylesheet changes, or visitors keep
 * the old one. Pages (the pre-rendered HTML at every clean address) are
 * network-first, so a rebuilt page is seen at once; offline, a page visited
 * before comes from its cached copy, and any other page from the shell, which
 * draws it from cached content. Content JSON is served network-first so new
 * routes and stories appear without a new worker. Photographs and map tiles
 * are cached as they are used, with the tile cache kept small.
 *
 * "Network" here means the server, not the browser's HTTP cache: GitHub Pages
 * lets a browser keep any file for ten minutes, so network-first pages and
 * content are revalidated (cache: 'no-cache'), and what goes into a versioned
 * cache is fetched past the HTTP cache (cache: 'reload'). Otherwise a visit
 * just before a deploy could pin the old code into the new version's cache
 * until the next bump.
 *
 * A new worker takes over at once (skipWaiting, claim). The view modules call
 * each other, so a tab must not run old code beside new: app/shell.html makes
 * a page that was already controlled reload once when the worker changes.
 */

const VERSION = 'v66';
const SHELL = `naarad-shell-${VERSION}`;
const PAGES = `naarad-pages-${VERSION}`;
const CONTENT = `naarad-content-${VERSION}`;
const MEDIA = `naarad-media-${VERSION}`;
const TILES = `naarad-tiles-${VERSION}`;
/* Offline route bundles (app/offline-bundles.js). Not versioned with the rest: a
   visitor's downloaded routes must survive a new release of the worker. */
const BUNDLES = 'naarad-bundles';
const TILE_LIMIT = 220;
const PAGE_LIMIT = 60;
const OFFLINE_SHELL = '/app/shell.html';

/* The shell: the homepage, the page template, and every script and stylesheet
   that draws a page (the map's own files load only on a route page). */
const SHELL_ASSETS = [
  '/',
  OFFLINE_SHELL,
  '/manifest.json',
  '/app/tokens.css',
  '/app/base.css',
  '/app/home.css',
  '/app/main.js',
  '/app/data.js',
  '/app/media.js',
  '/app/icons.js',
  '/app/previews.js',
  '/app/lightbox.js',
  '/app/gpx.js',
  '/app/elevation-cursor.js',
  '/app/elevation-model.js',
  '/app/route-workspace.js',
  '/app/audio.js',
  '/app/idb.js',
  '/app/outbox.js',
  '/app/journey-store.js',
  '/app/listen-tracker.js',
  '/app/motion.js',
  '/app/dither.js',
  '/app/route-draw.js',
  '/app/studio-store.js',
  '/app/urls.js',
  '/app/share.js',
  '/app/filter-prefs.js',
  '/app/itinerary.js',
  '/app/i18n.js',
  '/app/seo.js',
  '/app/views/home.js',
  '/app/walking.js',
  '/app/account-ui.js',
  '/app/account.js',
  '/app/backend.js',
  '/app/config.js',
  '/app/events.js',
  '/app/explore.css',
  '/app/info.css',
  '/app/island.js',
  '/app/journey.css',
  '/app/moderation.css',
  '/app/offline-bundles.js',
  '/app/offline-state.js',
  '/app/offline-ui.js',
  '/app/route.css',
  '/app/storage-budget.js',
  '/app/story.css',
  '/app/studio.css',
  '/app/views/explore.js',
  '/app/views/info.js',
  '/app/views/journey.js',
  '/app/views/route.js',
  '/app/views/story.js',
  '/app/views/discover.js',
  '/app/atlas.js',
  '/app/views/collection.js',
  '/app/views/studio.js',
  '/app/views/media-library.js',
  '/app/views/moderation.js',
  '/app/fonts/DMSans.woff2',
  '/app/fonts/PlayfairDisplay.woff2',
  '/app/fonts/Caveat-latin.woff2',
  '/Images/cropped_logo.png',
];

/* The data every page is drawn from, kept at install: offline, a page the visitor
   never opened needs it, and a copy cached by the first visit may not have landed yet. */
const CONTENT_ASSETS = ['/content/routes.json', '/content/stories.json', '/content/collections.json', '/content/photo-sources.json', '/content/locales.json', '/content/practical/hampi-heritage-trail.json', '/content/practical/thanjavur-living-heritage.json', '/content/practical/auroville-explorer.json', '/routes/geo-tracks.json', '/discover/seed-tours.json'];

const isContent = (url) => url.pathname.startsWith('/content/') || url.pathname.startsWith('/discover/') || url.pathname.startsWith('/routes/');
const isMedia = (url) => url.pathname.startsWith('/Images/');
const isTile = (url) => /tile\.openstreetmap\.org|server\.arcgisonline\.com/.test(url.host);
const isAppCode = (url) => url.pathname.startsWith('/app/');

/* The same request, made to the server (see the note at the top). A request
   that cannot be rebuilt (some navigations) is used as it came. */
function asked(request, cache) {
  try { return new Request(request, { cache }); } catch { return request; }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // One missing file must not fail the whole install.
    const content = await caches.open(CONTENT);
    await Promise.all([
      ...SHELL_ASSETS.map((asset) => cache.add(asked(asset, 'reload')).catch(() => {})),
      ...CONTENT_ASSETS.map((asset) => content.add(asked(asset, 'reload')).catch(() => {})),
    ]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL, PAGES, CONTENT, MEDIA, TILES, BUNDLES]);
    const names = await caches.keys();
    await Promise.all(names.filter((name) => !keep.has(name)).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function trim(cacheName, limit) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= limit) return;
  await Promise.all(keys.slice(0, keys.length - limit).map((key) => cache.delete(key)));
}

const fromBundle = (request) => caches.match(request, { cacheName: BUNDLES, ignoreSearch: true });

/* Pass `fresh` for this site's own files: what is stored under a version is
   fetched past the HTTP cache. Map tiles are another site's, and stay as they come. */
async function cacheFirst(request, cacheName, fresh = false) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(fresh ? asked(request, 'reload') : request).catch(async (error) => (await fromBundle(request)) || Promise.reject(error));
  if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
  return response;
}

/* A page is cached under its path alone: ?stop= and ?q= are read by the
   script, so /routes/x/?stop=3 is the same document as /routes/x/. */
const pageKey = (url) => `${url.origin}${url.pathname}`;

async function page(request, url) {
  const cache = await caches.open(PAGES);
  try {
    const response = await fetch(asked(request, 'no-cache'));
    if (response.ok && !response.redirected) {
      await cache.put(pageKey(url), response.clone());
      await trim(PAGES, PAGE_LIMIT);
    }
    return response;
  } catch (error) {
    return (await cache.match(pageKey(url)))
      || (await caches.match(pageKey(url)))
      || (await caches.match(OFFLINE_SHELL))
      || Response.error();
  }
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(asked(request, 'no-cache'));
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const hit = (await cache.match(request)) || (await fromBundle(request));
    if (hit) return hit;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (isTile(url)) {
    event.respondWith(cacheFirst(request, TILES).then(async (response) => {
      await trim(TILES, TILE_LIMIT);
      return response;
    }).catch(() => Response.error()));
    return;
  }

  if (url.origin !== location.origin) return;
  // A <video> asks for byte ranges (206), which Cache.put rejects and Safari will not replay from a cache.
  if (request.destination === 'video' || request.headers.has('range')) return;

  // Pages first: /routes/<slug>/ is a page, though /routes/ also holds track data.
  if (request.mode === 'navigate') { event.respondWith(page(request, url)); return; }
  if (isContent(url)) { event.respondWith(networkFirst(request, CONTENT)); return; }
  if (isMedia(url)) { event.respondWith(cacheFirst(request, MEDIA, true)); return; }
  if (isAppCode(url)) { event.respondWith(cacheFirst(request, SHELL, true)); return; }
});
