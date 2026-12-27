/* Collections: routes grouped under a title, an introduction and a named curator. /collections/ lists them
   and /collections/<slug>/ shows one with its route cards. Written by hand in content/collections.json; a route
   a collection names that does not exist is simply left out. */

import { picture, escapeHtml, getPhoto } from '../media.js';
import { icon } from '../icons.js';
import * as Data from '../data.js';
import { routeCard } from './home.js';
import { routePreview } from '../previews.js';
import { collectionPath, routePath, cataloguePath, pilotExploreUrl, pilotRouteUrl, PILOT_VISITOR_SIGNIN } from '../urls.js';
import * as Seo from '../seo.js';
import { loadPrefs, savePrefs, clearPrefs } from '../filter-prefs.js';
import * as I18n from '../i18n.js';

const COLLECTION_PREFS_KEY = 'naarad.filters.collections.v1';

let loading = null;

/** Every collection. A file that cannot be read rejects, and is read again next time. */
export function loadCollections() {
  loading ||= readCollections().catch((error) => { loading = null; throw error; });
  return loading;
}

async function readCollections() {
  const response = await fetch('/content/collections.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`/content/collections.json: ${response.status}`);
  try {
    return ((await response.json()).collections || []).map((collection) => ({ intro: [], routes: [], category: '', standfirst: '', curator: 'the Naarad editorial team', ...collection }));
  } catch (error) { throw new Error(`/content/collections.json: ${error.message}`); }
}

export async function getCollection(slug) {
  return (await loadCollections()).find((collection) => collection.slug === slug) || null;
}

/** The routes a collection names, in its order, skipping any that do not exist. */
export async function routesOf(collection) {
  const all = await Data.loadRoutes();
  return (collection.routes || []).map((slug) => all.find((route) => route.slug === slug)).filter(Boolean);
}

/** Collections that include a route, for the route page. Empty when the file cannot be read. */
export async function collectionsWith(slug) {
  try { return (await loadCollections()).filter((collection) => collection.routes.includes(slug)); } catch { return []; }
}

const photoOf = (route) => route?.media?.card || route?.media?.photo || null;
/** The route whose photograph fronts a collection: its named cover, else the first route that has a photograph. */
const coverOf = (collection, routes) => routes.find((route) => route.slug === collection.cover && photoOf(route)) || routes.find((route) => photoOf(route)) || null;
const count = (n) => `${n} ${n === 1 ? 'route' : 'routes'}`;

/** Up to five of the collection's routes as photographs: the cover route large, the rest beside it, each a link. */
function mosaic(collection, routes) {
  const shown = routes.filter((route) => photoOf(route) && getPhoto(photoOf(route)));
  const lead = coverOf(collection, shown);
  const seen = new Set();   // two routes can share a photograph; show it once
  const tiles = (lead ? [lead, ...shown.filter((route) => route !== lead)] : []).filter((route) => !seen.has(photoOf(route)) && seen.add(photoOf(route))).slice(0, 5);
  if (!tiles.length) return '';
  return `<nav class="collection-mosaic is-${tiles.length}" aria-label="Photographs from this collection">
    ${tiles.map((route, index) => `<a class="collection-mosaic-tile${index === 0 ? ' is-lead' : ''}" href="${routePath(route.slug)}" aria-label="${escapeHtml(route.name)}, ${escapeHtml(route.location || route.region || 'India')}">
      ${picture(photoOf(route), { sizes: index === 0 ? '(max-width: 1023px) 100vw, 50vw' : '(max-width: 1023px) 50vw, 25vw', alt: '', ratio: index === 0 ? '4 / 3' : '1 / 1', priority: index === 0 })}
      <span class="collection-mosaic-name" aria-hidden="true">${escapeHtml(route.name)}</span>
    </a>`).join('\n    ')}
  </nav>`;
}

/** With no photograph, the first mapped route's line is a better picture than a blank. */
function fallbackPicture(routes) {
  const mapped = routes.find((route) => route.geometry?.coordinates?.length);
  return mapped
    ? `<span class="collection-card-map">${routePreview(mapped, { width: 360, height: 240, numbered: false })}</span>`
    : '<span class="photo photo-missing" aria-hidden="true"></span>';
}

function card(collection, routes) {
  const lead = coverOf(collection, routes);
  return `<a class="collection-card" href="${collectionPath(collection.slug)}" data-collection="${escapeHtml(collection.slug)}" aria-labelledby="cc-${escapeHtml(collection.slug)}" aria-describedby="cd-${escapeHtml(collection.slug)}">
    ${lead ? picture(photoOf(lead), { sizes: '(max-width: 760px) 100vw, 360px', alt: '', ratio: '3 / 2' }) : fallbackPicture(routes)}
    <span class="collection-card-copy">
      <span class="eyebrow eyebrow-mark">${escapeHtml(collection.category)} · ${count(routes.length)}</span>
      <strong id="cc-${escapeHtml(collection.slug)}">${escapeHtml(collection.title)}</strong>
      <small id="cd-${escapeHtml(collection.slug)}">${escapeHtml(collection.standfirst)}</small>
      <small class="collection-card-by">Curated by ${escapeHtml(collection.curator)}</small>
    </span>
  </a>`;
}

/** The strip of collection cards the catalogue shows under its theme tiles. Empty if there are none. */
export async function strip(limit = 5) {
  try {
    const all = (await loadCollections()).slice(0, limit);
    if (!all.length) return '';
    const cards = await Promise.all(all.map(async (collection) => card(collection, await routesOf(collection))));
    return `<section class="collection-strip" aria-labelledby="collections-title">
      <div class="section-head"><div><p class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('flt_collections_title', 'Collections'))}</p><h2 class="section-title" id="collections-title"${I18n.contentLangAttr()}>Routes, grouped.</h2></div>
      <div class="section-head-aside"><a class="text-link" href="/collections/" data-view="collections">${escapeHtml(I18n.t('flt_all_collections_link', 'All collections'))} ${icon('arrow')}</a></div></div>
      <div class="collection-grid">${cards.join('')}</div>
    </section>`;
  } catch { return ''; }
}

let indexItems = [];
let indexQuery = '';
let indexCategory = 'all';
let indexNotify = null;

function indexCategories() {
  return [...new Set(indexItems.map(({ collection }) => collection.category).filter(Boolean))];
}

function matchesCollection({ collection, routes }) {
  if (indexCategory !== 'all' && collection.category !== indexCategory) return false;
  const terms = indexQuery.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const haystack = [
    collection.title,
    collection.standfirst,
    collection.category,
    collection.curator,
    ...(collection.intro || []),
    ...routes.flatMap((route) => [route.name, route.location, route.region, ...(route.themes || [])]),
  ].filter(Boolean).join(' ').toLocaleLowerCase();
  return terms.every((term) => haystack.includes(term));
}

export function filteredCollections() {
  return indexItems.filter(matchesCollection);
}

export function filterParams() {
  return indexCategory !== 'all' ? { category: indexCategory } : {};
}

export const currentQuery = () => indexQuery;
export function onChange(fn) { indexNotify = fn; }

function renderCards(items) {
  if (!items.length) {
    return `<div class="empty-state catalogue-empty">${icon('search')}<div><strong>${escapeHtml(I18n.t('flt_no_collections', 'No matching collections'))}</strong><p${I18n.contentLangAttr()}>No collections match your search or category filter. Reset filters to see every collection.</p><div class="catalogue-empty-actions"><button type="button" class="button button-sm" data-collection-reset>${escapeHtml(I18n.t('ctrl_reset_filters', 'Reset filters'))}</button><a class="text-link" href="/routes/" data-view="routes">${escapeHtml(I18n.t('ctrl_browse_all', 'Browse all routes'))} ${icon('arrow')}</a></div></div></div>`;
  }
  return items.map(({ collection, routes }) => card(collection, routes)).join('');
}

const collectionCountText = (n) => `${n} ${n === 1 ? I18n.t('flt_collections_word_one', 'collection') : I18n.t('flt_collections_word_many', 'collections')}`;

export function applyCollectionFilters({ persist = true, push = false } = {}) {
  if (!indexItems.length) return;
  if (persist) {
    const prefs = { ...filterParams() };
    if (indexQuery.trim()) prefs.q = indexQuery.trim();
    savePrefs(COLLECTION_PREFS_KEY, prefs);
  }
  const shown = filteredCollections();
  if (typeof document === 'undefined') return;
  const target = document.querySelector('#collection-grid');
  if (target) target.innerHTML = renderCards(shown);
  const countNode = document.querySelector('#collection-count');
  if (countNode) countNode.textContent = collectionCountText(shown.length);
  const hasFilters = Boolean(indexQuery.trim() || indexCategory !== 'all');
  const reset = document.querySelector('.collection-status-row [data-collection-reset]');
  if (reset) reset.hidden = !hasFilters;
  document.querySelectorAll('[data-collection-category]').forEach((button) => {
    const active = button.dataset.collectionCategory === indexCategory;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  indexNotify?.({ push });
}

export function setCollectionQuery(value, { push = false } = {}) {
  indexQuery = String(value || '').slice(0, 120);
  applyCollectionFilters({ persist: true, push });
}

export function setCollectionCategory(value) {
  const raw = String(value || '').trim().toLocaleLowerCase();
  indexCategory = raw === 'all' ? 'all' : (indexCategories().find((name) => name.toLocaleLowerCase() === raw) || 'all');
  applyCollectionFilters({ persist: true, push: true });
}

export function resetCollectionFilters() {
  indexQuery = '';
  indexCategory = 'all';
  clearPrefs(COLLECTION_PREFS_KEY);
  if (typeof document !== 'undefined') {
    const input = document.querySelector('#collection-query');
    if (input) input.value = '';
  }
  applyCollectionFilters({ persist: false, push: true });
}

export function restoreCollectionFilters(hasExplicitParams = false) {
  if (hasExplicitParams || !indexItems.length) return false;
  const saved = loadPrefs(COLLECTION_PREFS_KEY);
  if (!saved) return false;
  const nextQuery = String(saved.q || '').trim().slice(0, 120);
  const rawCategory = String(saved.category || '').trim().toLocaleLowerCase();
  const nextCategory = indexCategories().find((name) => name.toLocaleLowerCase() === rawCategory) || 'all';
  if (!nextQuery && nextCategory === 'all') return false;
  indexQuery = nextQuery;
  indexCategory = nextCategory;
  if (typeof document !== 'undefined') {
    const input = document.querySelector('#collection-query');
    if (input) input.value = indexQuery;
  }
  applyCollectionFilters({ persist: false, push: false });
  return true;
}

export const stylesheet = '/app/explore.css';

export async function renderIndex(context = {}) {
  let all;
  try { all = await loadCollections(); } catch { all = null; }
  if (!all?.length) {
    indexItems = [];
    return `<div class="collection-index"><header class="catalogue-hero dither-band" data-dither="sand"><div><p class="eyebrow eyebrow-mark">Collections</p><h1 class="display">Routes, grouped.</h1>
      <p class="lede">${all ? 'No collections are published yet.' : 'Collections could not load right now.'} <a class="text-link" href="/routes/" data-view="routes">Browse every route</a>.</p></div></header></div>`;
  }
  indexItems = await Promise.all(all.map(async (collection) => ({ collection, routes: await routesOf(collection) })));
  const categories = indexCategories();
  indexQuery = String(context?.query ?? context?.params?.get('q') ?? '').trim().slice(0, 120);
  const rawCategory = String(context?.params?.get('category') || '').trim().toLocaleLowerCase();
  indexCategory = categories.find((name) => name.toLocaleLowerCase() === rawCategory) || 'all';
  const shown = filteredCollections();
  const hasFilters = Boolean(indexQuery || indexCategory !== 'all');
  const cLang = I18n.contentLangAttr();
  return `<div class="collection-index">
    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/routes/" data-view="routes">${escapeHtml(I18n.t('nav_routes', 'Routes'))}</a>${icon('chevron')}<b aria-current="page">${escapeHtml(I18n.t('flt_collections_title', 'Collections'))}</b></nav>
    <header class="catalogue-hero dither-band" data-dither="sand"><div>
      <p class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('flt_collections_title', 'Collections'))}</p>
      <h1 class="display"${cLang}>Routes, grouped.</h1>
      <p class="lede"${cLang}>Hand-picked sets of routes, each with a short introduction. ${all.length} ${all.length === 1 ? 'collection' : 'collections'} so far.</p>
      ${I18n.localeNotice()}
    </div></header>
    <div class="collection-controls">
      <form class="catalogue-search" role="search" aria-label="${escapeHtml(I18n.t('flt_search_collections', 'Search collections'))}" action="/collections/" data-collection-search>
        <label class="sr-only" for="collection-query">${escapeHtml(I18n.t('flt_search_collections', 'Search collections'))}</label>
        ${icon('search')}
        <input id="collection-query" type="search" name="q" placeholder="${escapeHtml(I18n.t('flt_search_collections_ph', 'Search collections, places or themes'))}" autocomplete="off" value="${escapeHtml(indexQuery)}">
      </form>
      ${categories.length > 1 ? `<div class="filter-chips" role="group" aria-label="Filter collections by category">
        <button type="button" data-collection-category="all" class="${indexCategory === 'all' ? 'is-active' : ''}" aria-pressed="${indexCategory === 'all'}">${escapeHtml(I18n.t('flt_all', 'All'))}</button>
        ${categories.map((name) => `<button type="button" data-collection-category="${escapeHtml(name)}" class="${indexCategory === name ? 'is-active' : ''}" aria-pressed="${indexCategory === name}"${cLang}>${escapeHtml(name)}</button>`).join('')}
      </div>` : ''}
      <div class="collection-status-row">
        <p class="data-note"><span id="collection-count" role="status">${escapeHtml(collectionCountText(shown.length))}</span></p>
        <button type="button" class="text-link" data-collection-reset${hasFilters ? '' : ' hidden'}>${escapeHtml(I18n.t('ctrl_reset_filters', 'Reset filters'))}</button>
      </div>
    </div>
    <div id="collection-grid" class="collection-grid">${renderCards(shown)}</div>
  </div>`;
}

export async function indexMeta() {
  const all = await loadCollections();
  const first = all[0] ? coverOf(all[0], await routesOf(all[0])) : null;
  return {
    title: 'Collections · Naarad',
    description: 'Hand-picked sets of Naarad’s heritage walking routes across India, each with a short introduction.',
    path: '/collections/',
    card: {
      name: 'collections',
      eyebrow: 'Collections',
      title: 'Routes, grouped.',
      facts: [`${all.length} collections from Naarad editorial`],
      photo: photoOf(first),
      route: null,
      alt: 'Routes, grouped: the Naarad collections.',
    },
    schema: [Seo.breadcrumbs([['Routes', '/routes/'], ['Collections', '/collections/']])],
  };
}

function collectionItinerary(collection, routes) {
  if (!routes.length) return '';
  const measured = routes.filter((route) => route.durationMin != null);
  const totalMin = measured.reduce((sum, route) => sum + route.durationMin, 0);
  const durationLine = measured.length === routes.length
    ? `Combined measured duration: ${Data.formatDuration(totalMin)} across ${routes.length} ${routes.length === 1 ? 'route' : 'routes'}.`
    : measured.length
      ? `${Data.formatDuration(totalMin)} measured across ${measured.length} of ${routes.length} routes; ${routes.length - measured.length} not yet measured.`
      : 'Route durations in this collection are not yet measured.';
  const cLang = I18n.contentLangAttr();
  const notMeasured = I18n.t('disc_not_measured', Data.NOT_MEASURED);
  return `<section class="collection-itinerary" aria-labelledby="collection-itinerary-title">
    <div class="section-head">
      <div>
        <p class="eyebrow eyebrow-mark"${cLang}>Ordered stops and times</p>
        <h2 class="section-title" id="collection-itinerary-title"${cLang}>Routes in this collection</h2>
      </div>
      <div class="section-head-aside"><p${cLang}>${escapeHtml(durationLine)}</p></div>
    </div>
    <ol class="collection-route-list">
      ${routes.map((route, idx) => {
        const href = routePath(route.slug);
        const pilotHref = pilotRouteUrl(route);
        const duration = Data.formatDuration(route.durationMin) || notMeasured;
        const distance = Data.formatDistance(route.distanceM) || notMeasured;
        return `<li class="collection-route-item">
          <div class="collection-route-item-head">
            <div>
              <span class="stop-index">${idx + 1}</span>
              <a href="${href}" data-route="${escapeHtml(route.slug)}"${cLang}><strong>${escapeHtml(route.name)}</strong></a>
              <span class="data-note"${cLang}>${escapeHtml(route.location || route.region || 'Location not listed')}</span>
            </div>
            <div class="collection-route-item-meta">
              <span>${icon('clock')}${escapeHtml(duration)}</span>
              <span>${icon('walk')}${escapeHtml(distance)}</span>
              <button type="button" class="button button-sm" data-action="copy-link" data-share-url="${escapeHtml(href)}">${icon('link')} <span>${escapeHtml(I18n.t('ctrl_copy_link', 'Copy link'))}</span></button>
              <a class="text-link" href="${escapeHtml(pilotHref)}">${escapeHtml(I18n.t('ctrl_open_app', 'Open visitor app'))} ${icon('arrow')}</a>
            </div>
          </div>
          ${route.stops?.length ? `<ol class="collection-stop-preview" aria-label="Ordered stops for ${escapeHtml(route.name)}"${cLang}>
            ${route.stops.map((stop) => `<li><a href="${routePath(route.slug, stop.order === route.stops[0].order ? null : stop.order)}">${stop.order}. ${escapeHtml(stop.name)}</a></li>`).join('')}
          </ol>` : `<p class="data-note"${cLang}>Ordered stops are not yet published for this route.</p>`}
        </li>`;
      }).join('')}
    </ol>
  </section>
  <section class="collection-access" aria-labelledby="collection-access-title">
    <h2 id="collection-access-title" class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('access_eyebrow', 'Access and offline use'))}</h2>
    <p${cLang}>Every route in this collection opens free in your browser without signing in. Check each route page for surface notes and local site hours; step-free accessibility has not been surveyed across routes.</p>
    <p class="data-note"${cLang}>Opening a route online caches its page and written text for offline reading and device read-aloud. Interactive map tiles require a live connection, and downloadable offline audio bundles are not part of this release.</p>
    <div class="portal-card-actions">
      <a class="button button-primary button-sm" href="${escapeHtml(pilotExploreUrl())}">${escapeHtml(I18n.t('ctrl_open_app', 'Open visitor app'))} ${icon('arrow')}</a>
      <a class="button button-sm" href="${cataloguePath('', '/routes/', { collection: collection.slug })}" data-view="routes">${escapeHtml(I18n.t('flt_filter_col_map', 'Filter collection on map'))} ${icon('arrow')}</a>
      <a class="text-link" href="${PILOT_VISITOR_SIGNIN}">${escapeHtml(I18n.t('ctrl_visitor_signin', 'Visitor sign-in'))} ${icon('arrow')}</a>
    </div>
  </section>`;
}

export async function render({ collection }) {
  const routes = await routesOf(collection);
  const [first, ...more] = collection.intro || [];
  const cLang = I18n.contentLangAttr();
  return `<article class="collection-page" data-collection="${escapeHtml(collection.slug)}">
    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/routes/" data-view="routes">${escapeHtml(I18n.t('nav_routes', 'Routes'))}</a>${icon('chevron')}<a href="/collections/" data-view="collections">${escapeHtml(I18n.t('flt_collections_title', 'Collections'))}</a>${icon('chevron')}<b aria-current="page"${cLang}>${escapeHtml(collection.title)}</b></nav>
    ${mosaic(collection, routes)}
    <header class="catalogue-hero dither-band" data-dither="sand"><div>
      <p class="eyebrow eyebrow-mark"${cLang}>${escapeHtml(collection.category)} collection · ${count(routes.length)}</p>
      <h1 class="display"${cLang}>${escapeHtml(collection.title)}</h1>
      <p class="lede"${cLang}>${escapeHtml(collection.standfirst)}</p>
      <p class="data-note"${cLang}>Curated by ${escapeHtml(collection.curator)}</p>
      ${I18n.localeNotice()}
    </div></header>
    <div class="collection-intro"${cLang}>
      <p>${escapeHtml(first || '')}</p>
      ${more.length ? `<details><summary class="text-link">${escapeHtml(I18n.t('flt_read_more', 'Read more'))}</summary>${more.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('')}</details>` : ''}
    </div>
    <section aria-label="Routes in this collection">${routes.length ? `<div class="route-card-grid">${routes.map((route) => routeCard(route)).join('')}</div>` : '<p class="catalogue-empty">None of this collection\'s routes are published yet.</p>'}</section>
    ${collectionItinerary(collection, routes)}
  </article>`;
}

export async function meta({ collection }) {
  const routes = await routesOf(collection);
  const lead = coverOf(collection, routes);
  const path = collectionPath(collection.slug);
  return {
    title: `${collection.title} · Naarad`,
    description: collection.standfirst,
    path,
    card: {
      name: `collection-${collection.slug}`,
      eyebrow: `${collection.category} collection`,
      title: collection.title,
      facts: [count(routes.length), 'Naarad editorial'],
      photo: photoOf(lead),
      route: null,
      alt: `${collection.title}: a Naarad collection of ${count(routes.length)}.`,
    },
    schema: [Seo.breadcrumbs([['Routes', '/routes/'], ['Collections', '/collections/'], [collection.title, path]])],
  };
}
