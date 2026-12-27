import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
globalThis.fetch = async (input) => {
  const url = String(input);
  if (!url.startsWith('/')) return new Response('missing', { status: 404 });
  const file = new URL(url.slice(1), ROOT);
  return fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response('missing', { status: 404 });
};

const Media = await import('../app/media.js');
const Data = await import('../app/data.js');
const Urls = await import('../app/urls.js');
const Share = await import('../app/share.js');
const InfoView = await import('../app/views/info.js');
const ExploreView = await import('../app/views/explore.js');
const CollectionView = await import('../app/views/collection.js');
const DiscoverView = await import('../app/views/discover.js');
const RouteView = await import('../app/views/route.js');
const HomeView = await import('../app/views/home.js');
const JourneyView = await import('../app/views/journey.js');
const StudioView = await import('../app/views/studio.js');
const MediaLibraryView = await import('../app/views/media-library.js');
const Itinerary = await import('../app/itinerary.js');
const FilterPrefs = await import('../app/filter-prefs.js');
const CheckSitemap = await import('../scripts/check-sitemap.mjs');
await Media.loadMedia();
const routes = await Data.loadRoutes();

test('venues page renders partner workflow, QR instructions, role-distinct CTAs and SEO metadata', async () => {
  const html = await InfoView.render({ view: 'venues' });
  assert.match(html, /<header class="info-hero dither-band" data-dither="sand">/);
  assert.match(html, /<h1 class="display">/);
  assert.match(html, /href="https:\/\/app\.naarad\.io\/venue\/\?account=on"[^>]*>Open venue partner portal/);
  assert.match(html, /Partner workflow/);
  assert.match(html, /QR scan-to-tour instructions/);
  assert.match(html, /On-site and offline visitor guidance/);
  assert.match(html, /href="https:\/\/app\.naarad\.io\/creators\/\?accounts=on"[^>]*>Creator Studio sign-in/);
  assert.match(html, /href="https:\/\/app\.naarad\.io\/journey\/\?accounts=on"[^>]*>Visitor sign-in/);
  assert.match(html, /href="\/explore\/"[^>]*>Explore free as guest/);

  const meta = InfoView.meta({ view: 'venues' });
  assert.equal(meta.title, 'Venues · Naarad');
  assert.equal(meta.path, '/venues/');
  assert.ok(meta.description && meta.description !== InfoView.meta({ view: 'about' }).description);
  assert.deepEqual(meta.schema.map((node) => node['@type']), ['BreadcrumbList', 'Organization']);
});

test('venues route is wired into urls, shell navigation, footer, redirect script and router', () => {
  assert.ok(Urls.SECTIONS.includes('venues'));
  assert.equal(Urls.sectionPath('venues'), '/venues/');
  assert.equal(Urls.legacyTarget(new URL('/?view=venues', Urls.ORIGIN)), '/venues/');

  const shell = fs.readFileSync(new URL('app/shell.html', ROOT), 'utf8');
  assert.match(shell, /id="nav-venues" href="\/venues\/" data-view="venues">Venues<\/a>/);
  const footer = shell.match(/<footer[\s\S]*?<\/footer>/)[0];
  assert.match(footer, /href="\/venues\/" data-view="venues">Venues<\/a>/);
  const redirectMatch = shell.match(/\/\^\\\/\(([a-z|]+)\)\$\/\.test\(path\)/);
  assert.ok(redirectMatch, 'shell redirect regex for top-level routes should be present');
  const redirectedSections = new Set(redirectMatch[1].split('|'));
  for (const section of new Set([...Urls.SECTIONS, 'collections', 'venues'])) {
    assert.ok(redirectedSections.has(section), `shell redirect should include /${section}`);
  }

  const main = fs.readFileSync(new URL('app/main.js', ROOT), 'utf8');
  assert.match(main, /name:\s*'venues',\s*path:\s*'\/venues\/',\s*view:\s*'info',\s*nav:\s*'venues'/);
});

test('route discovery supports collection filter, tokenized local search, initial sorting, no-result and reset', async () => {
  const initial = await ExploreView.render({ params: new URLSearchParams('collection=temples-across-india&sort=short') });
  assert.match(initial, /id="filter-collection"/);
  assert.deepEqual(ExploreView.filterParams(), { collection: 'temples-across-india', sort: 'short' });
  const filtered = ExploreView.filteredRoutes();
  assert.ok(filtered.length > 0 && filtered.length < routes.length);
  const measured = filtered.filter((route) => route.distanceM != null).map((route) => route.distanceM);
  assert.deepEqual(measured, [...measured].sort((a, b) => a - b));

  const empty = await ExploreView.render({ params: new URLSearchParams('q=zzzz-no-such-place') });
  assert.match(empty, /No matching routes/);
  assert.match(empty, /data-clear-all[^>]*>Reset filters/);
  assert.equal((empty.match(/aria-live=|role="status"/g) || []).length, 1);

  const normalized = await ExploreView.render({ params: new URLSearchParams('region=karnataka&stories=TRUE&collection=invalid') });
  assert.deepEqual(ExploreView.filterParams(), { region: 'Karnataka', stories: '1' });
  assert.match(normalized, /Hampi/);

  await ExploreView.render({ params: new URLSearchParams('') });
  assert.deepEqual(ExploreView.filterParams(), {});
});

test('collections index provides local search, category filter, no-result state and reset', async () => {
  const allHtml = await CollectionView.renderIndex();
  assert.match(allHtml, /id="collection-query"/);
  assert.match(allHtml, /data-collection-category="Heritage"/);
  assert.match(allHtml, /id="collection-count" role="status"/);

  const catHtml = await CollectionView.renderIndex({ params: new URLSearchParams('category=nature') });
  assert.deepEqual(CollectionView.filterParams(), { category: 'Nature' });
  assert.ok(CollectionView.filteredCollections().every((entry) => entry.collection.category === 'Nature'));
  assert.match(catHtml, /Open-air routes/);

  const emptyHtml = await CollectionView.renderIndex({ params: new URLSearchParams('q=no-matching-collection-xyz') });
  assert.match(emptyHtml, /No matching collections/);
  assert.match(emptyHtml, /data-collection-reset[^>]*>Reset filters/);

  CollectionView.resetCollectionFilters();
  assert.deepEqual(CollectionView.filterParams(), {});
  assert.ok(CollectionView.filteredCollections().length >= 5);
});

test('public share helper builds clean same-origin URLs and safely falls back without sharing on cancel', async () => {
  assert.equal(Share.publicShareUrl('/routes/hampi-heritage-trail/?stop=2&accounts=on&offline-bundles=on', 'https://naarad.io'), 'https://naarad.io/routes/hampi-heritage-trail/?stop=2');
  assert.equal(Share.publicShareUrl('https://evil.example/phish', 'https://naarad.io'), null);
  assert.equal(Share.publicShareUrl('javascript:alert(1)', 'https://naarad.io'), null);

  let copiedText = null;
  const aborted = await Share.shareLink({
    title: 'Hampi',
    url: 'https://naarad.io/routes/hampi-heritage-trail/',
    nav: {
      share: async () => { const err = new Error('cancel'); err.name = 'AbortError'; throw err; },
      clipboard: { writeText: async (value) => { copiedText = value; } },
    },
  });
  assert.deepEqual(aborted, { ok: false, method: 'cancelled' });
  assert.equal(copiedText, null);

  const fallback = await Share.shareLink({
    title: 'Hampi',
    url: 'https://naarad.io/routes/hampi-heritage-trail/',
    nav: {
      clipboard: { writeText: async (value) => { copiedText = value; } },
    },
  });
  assert.deepEqual(fallback, { ok: true, method: 'clipboard' });
  assert.equal(copiedText, 'https://naarad.io/routes/hampi-heritage-trail/');

  let execCopied = false;
  const fakeField = { value: '', style: {}, setAttribute() {}, select() {}, setSelectionRange() {}, remove() {} };
  const legacyCopy = await Share.copyLink('https://naarad.io/routes/hampi-heritage-trail/', {
    nav: {},
    doc: {
      body: { append() {} },
      createElement: () => fakeField,
      execCommand: (cmd) => { execCopied = cmd === 'copy' && fakeField.value === 'https://naarad.io/routes/hampi-heritage-trail/'; return execCopied; },
    },
  });
  assert.deepEqual(legacyCopy, { ok: true, method: 'execCommand' });
  assert.equal(execCopied, true);

  assert.equal(Urls.routePath('hampi-heritage-trail', -1), '/routes/hampi-heritage-trail/');
  assert.equal(Urls.routePath('hampi-heritage-trail', 1.5), '/routes/hampi-heritage-trail/');
  assert.equal(Urls.cataloguePath('   ', '/routes/', { sport: '', region: 'Karnataka' }), '/routes/?region=Karnataka');
});

test('route, discover and creator pages preserve guest access, share/copy controls and readable signed-out CTAs', async () => {
  const hampi = routes.find((route) => route.slug === 'hampi-heritage-trail');
  const routeHtml = await RouteView.render({ route: hampi, stop: 2 });
  assert.match(routeHtml, /data-action="share" data-share-url="\/routes\/hampi-heritage-trail\/\?stop=2"/);
  assert.match(routeHtml, /data-action="copy-link" data-share-url="\/routes\/hampi-heritage-trail\/\?stop=2"/);
  assert.match(routeHtml, /href="https:\/\/app\.naarad\.io\/journey\/\?accounts=on"[^>]*>Visitor sign-in/);
  assert.match(routeHtml, /href="https:\/\/app\.naarad\.io\/creators\/\?accounts=on"[^>]*>Creator Studio sign-in/);

  const discoverHtml = await DiscoverView.render();
  assert.match(discoverHtml, /id="discover-query"/);
  assert.match(discoverHtml, /href="\/routes\/"[^>]*>Browse all routes/);
  assert.match(discoverHtml, /href="https:\/\/app\.naarad\.io\/journey\/\?accounts=on"[^>]*>Visitor sign-in/);
  assert.match(discoverHtml, /href="https:\/\/app\.naarad\.io\/creators\/\?accounts=on"[^>]*>Creator Studio sign-in/);
  assert.match(discoverHtml, /href="https:\/\/app\.naarad\.io\/venue\/\?account=on"[^>]*>Venue partner portal/);
  assert.match(discoverHtml, /href="\/venues\/"[^>]*>Venue partner guide/);

  const mediaHtml = MediaLibraryView.render();
  assert.match(mediaHtml, /href="https:\/\/app\.naarad\.io\/creators\/\?accounts=on"[^>]*>Sign in to Creator Studio/);

  const homeHtml = await HomeView.render();
  const hero = homeHtml.match(/<section class="home-hero dither-band"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(hero, /button-ghost/);
  assert.match(homeHtml, /href="\/venues\/"[^>]*>Venue partner guide/);
  assert.doesNotMatch(await JourneyView.render(), /button-ghost/);
  assert.doesNotMatch(await StudioView.render(), /button-ghost/);
});

test('venues 404 fallback, singular /venue redirect and sitemap checker handle /venues/ cleanly', async () => {
  assert.equal(Urls.legacyTarget(new URL('/venue', Urls.ORIGIN)), '/venues/');
  assert.equal(Urls.legacyTarget(new URL('/venue/', Urls.ORIGIN)), '/venues/');

  const shell = fs.readFileSync(new URL('app/shell.html', ROOT), 'utf8');
  assert.match(shell, /\\\/venue\\\/\?/);
  assert.match(shell, /explore\|routes\|stories\|collections\|creators\|venues\|journey\|about/);

  const notFound = await InfoView.render({ view: 'not-found' });
  assert.match(notFound, /href="\/venues\/"[^>]*>Venue partners/);

  const mediaMeta = MediaLibraryView.meta();
  assert.equal(mediaMeta.path, '/creators/media/');
  assert.ok(mediaMeta.card);
  assert.match(MediaLibraryView.render(), /href="\/creators\/" data-view="creators"/);

  const builtPages = CheckSitemap.findBuiltPages(fileURLToPath(ROOT));
  assert.ok(builtPages.every((page) => !page.address.includes('\\')));
});

test('itinerary finder uses real catalog fields, marks unmeasured routes honestly and manages local guest shortlist', async () => {
  Itinerary.clearShortlist();
  Itinerary.clearItineraryPrefs();

  const parsed = Itinerary.parseItineraryParams(new URLSearchParams('time=mid&place=karnataka&lang=EN'), routes);
  assert.deepEqual(parsed, { time: 'mid', place: 'Karnataka', lang: 'en' });

  const timed = Itinerary.matchItinerary(routes, { time: 'mid', place: 'Karnataka', lang: 'any' });
  assert.ok(timed.matches.every((route) => route.durationMin != null && route.durationMin >= 60 && route.durationMin <= 180));
  assert.ok(timed.omittedUnmeasured >= 1);

  const discoverHtml = await DiscoverView.render({ params: new URLSearchParams('time=mid&place=Karnataka') });
  assert.match(discoverHtml, /id="itinerary-finder"/);
  assert.match(discoverHtml, /unmeasured duration/);
  assert.match(discoverHtml, /Hampi Heritage Trail/);

  assert.equal(Itinerary.toggleShortlist('hampi-heritage-trail', routes), true);
  assert.equal(Itinerary.toggleShortlist('mysore-palace-heritage-walk', routes), true);
  assert.equal(Itinerary.toggleShortlist('does-not-exist', routes), false);
  const shortlisted = Itinerary.shortlistRoutes(routes);
  assert.deepEqual(shortlisted.map((route) => route.slug), ['hampi-heritage-trail', 'mysore-palace-heritage-walk']);

  const shortlistHtml = Itinerary.renderShortlist(routes);
  assert.match(shortlistHtml, /1 not yet measured/);
  assert.match(shortlistHtml, /data-shortlist-share/);
  assert.match(shortlistHtml, /data-shortlist-clear/);

  const shareText = Itinerary.shortlistShareText(routes, 'https://naarad.io');
  assert.match(shareText, /https:\/\/naarad\.io\/routes\/hampi-heritage-trail\//);
  assert.match(shareText, /https:\/\/naarad\.io\/routes\/mysore-palace-heritage-walk\//);

  Itinerary.clearShortlist();
  assert.deepEqual(Itinerary.shortlistRoutes(routes), []);
});

test('route and collection pages include ordered stops, honest durations, access guidance, app CTA and offline distinction', async () => {
  const hampi = routes.find((route) => route.slug === 'hampi-heritage-trail');
  const hampiHtml = await RouteView.render({ route: hampi, stop: 1 });
  assert.match(hampiHtml, /id="section-access"/);
  assert.match(hampiHtml, /Hosapete Junction \(HPT\)/);
  assert.match(hampiHtml, /Step-free and wheelchair accessibility have not been surveyed/);
  assert.match(hampiHtml, /Available offline after opening online:/);
  assert.match(hampiHtml, /Requires a live connection:/);
  assert.match(hampiHtml, /href="https:\/\/app\.naarad\.io\/routes\/hampi-heritage-trail\/"[^>]*>Open route in visitor app/);

  const mysore = routes.find((route) => route.slug === 'mysore-palace-heritage-walk');
  const mysoreHtml = await RouteView.render({ route: mysore });
  assert.match(mysoreHtml, /Transit, entry and opening-hour details are not yet published/);
  assert.match(mysoreHtml, /href="https:\/\/app\.naarad\.io\/routes\/mysore-palace-heritage-walk\/"[^>]*>Open route in visitor app/);

  const collections = await CollectionView.loadCollections();
  const royal = collections.find((item) => item.slug === 'royal-cities-of-the-south');
  const royalHtml = await CollectionView.render({ collection: royal });
  assert.match(royalHtml, /id="collection-itinerary-title"/);
  assert.match(royalHtml, /2 of 4 routes; 2 not yet measured/);
  assert.match(royalHtml, /Virupaksha Temple/);
  assert.match(royalHtml, /Ordered stops are not yet published for this route\./);
  assert.match(royalHtml, /id="collection-access-title"/);
  assert.match(royalHtml, /href="https:\/\/app\.naarad\.io\/explore\/"[^>]*>Open visitor app/);
  assert.match(royalHtml, /href="\/routes\/\?collection=royal-cities-of-the-south"/);
});

test('persistent local filter preferences restore safely across pages and clear on reset', async () => {
  FilterPrefs.clearPrefs('naarad.filters.routes.v1');
  FilterPrefs.clearPrefs('naarad.filters.collections.v1');

  await ExploreView.render({ params: new URLSearchParams('') });
  ExploreView.setFilter('distance', 'short');
  await ExploreView.render({ params: new URLSearchParams('') });
  assert.deepEqual(ExploreView.filterParams(), {});
  assert.equal(ExploreView.restoreSavedFilters(true), false);
  assert.equal(ExploreView.restoreSavedFilters(false), true);
  assert.deepEqual(ExploreView.filterParams(), { d: 'short' });
  ExploreView.clearAll();
  await ExploreView.render({ params: new URLSearchParams('') });
  assert.equal(ExploreView.restoreSavedFilters(false), false);

  await CollectionView.renderIndex();
  CollectionView.setCollectionCategory('Heritage');
  await CollectionView.renderIndex();
  assert.deepEqual(CollectionView.filterParams(), {});
  assert.equal(CollectionView.restoreCollectionFilters(false), true);
  assert.deepEqual(CollectionView.filterParams(), { category: 'Heritage' });
  CollectionView.resetCollectionFilters();
  await CollectionView.renderIndex();
  assert.equal(CollectionView.restoreCollectionFilters(false), false);
});
