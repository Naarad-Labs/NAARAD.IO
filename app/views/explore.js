/* Explore: the searchable catalogue, at /routes/ and again at /explore/.
   Desktop keeps the filters open beside a grid; the phone composition moves
   them into a scrolling row and a sheet (explore.css). The search is read from
   the address (?q=), so a filtered catalogue can be linked to. */

import { escapeHtml, picture } from '../media.js';
import { icon } from '../icons.js';
import * as Data from '../data.js';
import { routeCard } from './home.js';
import { loadCollections } from './collection.js';
import { atlasMarkup } from '../atlas.js';
import { loadPreviewTiles } from '../previews.js';
import * as Seo from '../seo.js';
import { loadPrefs, savePrefs, clearPrefs } from '../filter-prefs.js';
import { routeStatus } from '../urls.js';
import * as I18n from '../i18n.js';

const ROUTES_PREFS_KEY = 'naarad.filters.routes.v1';

const SPORTS = [
  { id: 'all', key: 'flt_all_routes', label: 'All routes' },
  { id: 'walk', key: 'flt_walk', label: 'Walk' },
  { id: 'hike', key: 'flt_hike', label: 'Hike' },
  { id: 'cycle', key: 'flt_cycle', label: 'Cycle' },
];

let routes = [];
let collections = [];
let query = '';
let sport = 'all';
let withStories = false;
let region = 'all';
let collection = 'all';
let distance = 'any';
let time = 'any';
let level = 'any';
let lang = 'any';
let langMode = 'published';
let plannedLang = 'any';
let sort = 'default';
let notify = null;
let origin = null;
const RECENT_KEY = 'naarad:recent-searches';

const rad = (degrees) => (degrees * Math.PI) / 180;
/** Kilometres between two [lng, lat] points (haversine). */
export function distanceKm(a, b) {
  const dLat = rad(b[1] - a[1]); const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
const startOf = (route) => route.geometry?.coordinates?.[0] || null;

/** The most common themes, each with a photograph from the first route that has it. */
export function themeTiles(list, count = 6) {
  const tally = new Map();
  for (const route of list) {
    for (const theme of route.themes || []) {
      const entry = tally.get(theme) || { theme, n: 0, photos: [] };
      entry.n += 1;
      const photo = route.cardPhoto || route.photo || null;
      if (photo && !entry.photos.includes(photo)) entry.photos.push(photo);
      tally.set(theme, entry);
    }
  }
  // A tile without a photograph, or a bookkeeping tag such as "Recorded track", is not an invitation to explore.
  const ranked = [...tally.values()].filter((entry) => entry.photos.length && !/^recorded/i.test(entry.theme))
    .sort((a, b) => b.n - a.n || a.theme.localeCompare(b.theme));
  // Two tiles should not show the same photograph when another is available.
  const used = new Set();
  return ranked.slice(0, count).map((entry) => {
    const photo = entry.photos.find((candidate) => !used.has(candidate)) || entry.photos[0];
    used.add(photo);
    return { theme: entry.theme, n: entry.n, photo };
  });
}

function recentSearches() {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter((item) => typeof item === 'string').slice(0, 5); } catch { return []; }
}
export function rememberSearch(value) {
  const text = String(value || '').trim();
  if (text.length < 3) return;
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([text, ...recentSearches().filter((item) => item !== text)].slice(0, 5))); } catch { /* private mode: no history */ }
}
/** Recent searches are added when the box is focused, not in render(), so a pre-rendered page matches what boot would draw. */
export function addRecentSuggestions() {
  const list = document.querySelector('#catalogue-suggestions');
  if (!list) return;
  const known = new Set([...list.querySelectorAll('option')].map((option) => option.value));
  for (const text of recentSearches()) {
    if (known.has(text)) continue;
    const option = document.createElement('option');
    option.value = text;
    list.prepend(option);
  }
}

export function routePublishedLanguages(route) {
  if (routeStatus(route) !== 'published') return [];
  const hasStopContent = Array.isArray(route?.stops) && route.stops.some(
    (stop) => Boolean((typeof stop?.story === 'string' && stop.story.trim()) || (typeof stop?.audio === 'string' && stop.audio.trim())),
  );
  if (!hasStopContent) return [];
  return Data.publishedLanguages(route);
}

export function routePlannedLanguages(route) {
  const published = new Set(routePublishedLanguages(route));
  const listed = new Set([
    ...Data.plannedLanguages(route),
    ...(Array.isArray(route?.languages) ? route.languages : []),
  ]);
  return I18n.LANGUAGE_CODES.filter((code) => listed.has(code) && !published.has(code));
}

function publishedLanguages() {
  const present = new Set(routes.flatMap((route) => routePublishedLanguages(route)));
  return I18n.LANGUAGE_CODES.filter((code) => present.has(code));
}

function plannedLanguages() {
  const present = new Set(routes.flatMap((route) => routePlannedLanguages(route)));
  return I18n.LANGUAGE_CODES.filter((code) => present.has(code));
}

function suggestions() {
  const names = new Set();
  for (const route of routes) {
    names.add(route.name);
    if (route.location) names.add(route.location);
    for (const theme of route.themes || []) names.add(theme);
  }
  return [...names].slice(0, 60);
}

const DISTANCES = {
  short: ['flt_dist_short', 'Under 3 km', 0, 3000],
  mid: ['flt_dist_mid', '3 to 10 km', 3000, 10000],
  long: ['flt_dist_long', 'Over 10 km', 10000, Infinity],
};
const TIMES = {
  short: ['flt_time_short', 'Under 1 hour', 0, 60],
  mid: ['flt_time_mid', '1 to 3 hours', 60, 180],
  long: ['flt_time_long', 'Over 3 hours', 180, Infinity],
};
const LEVELS = {
  easy: ['flt_easy', 'Easy'],
  moderate: ['flt_moderate', 'Moderate'],
  hard: ['flt_hard', 'Hard'],
};
const SORTS = {
  default: ['flt_sort_default', 'Suggested'],
  short: ['flt_sort_short', 'Shortest first'],
  long: ['flt_sort_long', 'Longest first'],
  stories: ['flt_sort_stories', 'Most stories'],
};
const inBand = (value, [, , low, high]) => value != null && value >= low && value < high;
const sportLabel = (item) => I18n.t(item.key, item.label);
const bandLabel = (band) => I18n.t(band[0], band[1]);
const levelLabel = (code) => I18n.t(LEVELS[code][0], LEVELS[code][1]);
const sortLabel = (code) => I18n.t(SORTS[code][0], SORTS[code][1]);
const pubLangOptionLabel = (code) => `${I18n.languageName(code)} (${I18n.t('lang_published', 'published')})`;
const plannedLangOptionLabel = (code) => `${I18n.languageName(code)} (${I18n.t('flt_planned_not_live', 'not live')})`;
const countText = (total) => `${total} ${total === 1 ? I18n.t('flt_route_one', 'route') : I18n.t('flt_route_many', 'routes')}${origin && sort === 'default' ? ` · ${I18n.t('flt_nearest_first', 'nearest first')}` : ''}`;

function routeLanguageStatusText(route) {
  const pub = routePublishedLanguages(route).map((code) => I18n.languageName(code));
  const plan = routePlannedLanguages(route).map((code) => I18n.languageName(code));
  if (pub.length) {
    const livePart = `${I18n.t('lang_published_label', 'Published')}: ${pub.join(', ')}`;
    return plan.length ? `${livePart} · ${I18n.t('lang_planned_label', 'Planned')}: ${plan.join(', ')}` : livePart;
  }
  if (plan.length) return `${I18n.t('flt_planned_only_prefix', 'Planned only')}: ${plan.join(', ')}`;
  return I18n.t('lang_none_published', 'No story language published yet');
}

function availableCollections() {
  const known = new Set(routes.map((route) => route.slug));
  return collections.filter((item) => (item.routes || []).some((slug) => known.has(slug)));
}

export function activeFilters() {
  const out = [];
  if (query.trim()) out.push(['query', `${I18n.t('ctrl_search', 'Search')}: ${query.trim()}`]);
  if (sport !== 'all') {
    const found = SPORTS.find((item) => item.id === sport);
    out.push(['sport', found ? sportLabel(found) : sport]);
  }
  if (region !== 'all') out.push(['region', `${I18n.t('flt_region', 'Region')}: ${region}`]);
  if (collection !== 'all') {
    const found = collections.find((item) => item.slug === collection);
    out.push(['collection', `${I18n.t('flt_collection', 'Collection')}: ${found?.title || collection}`]);
  }
  if (withStories) out.push(['stories', I18n.t('flt_has_stories', 'Has story stops')]);
  if (distance !== 'any') out.push(['distance', bandLabel(DISTANCES[distance])]);
  if (time !== 'any') out.push(['time', bandLabel(TIMES[time])]);
  if (level !== 'any') out.push(['level', levelLabel(level)]);
  if (lang !== 'any') {
    out.push(['lang', `${I18n.t('flt_pub_audio_chip', 'Published audio')}: ${I18n.languageName(lang)}`]);
  }
  if (langMode === 'planned') {
    out.push([
      'planned',
      plannedLang !== 'any'
        ? `${I18n.t('flt_planned_chip', 'Planned (not live)')}: ${I18n.languageName(plannedLang)}`
        : I18n.t('flt_planned_browse_chip', 'Planned translations (not live)'),
    ]);
  }
  return out;
}

export function filterParams() {
  const params = {};
  if (sport !== 'all') params.sport = sport;
  if (region !== 'all') params.region = region;
  if (collection !== 'all') params.collection = collection;
  if (withStories) params.stories = '1';
  if (distance !== 'any') params.d = distance;
  if (time !== 'any') params.t = time;
  if (level !== 'any') params.lv = level;
  if (lang !== 'any') params.lang = lang;
  if (langMode === 'planned') {
    if (plannedLang !== 'any') params.planned = plannedLang;
    else params.lmode = 'planned';
  }
  if (sort !== 'default') params.sort = sort;
  return params;
}

function matches(route) {
  if (distance !== 'any' && !inBand(route.distanceM, DISTANCES[distance])) return false;
  if (time !== 'any' && !inBand(route.durationMin, TIMES[time])) return false;
  if (level !== 'any' && route.difficulty !== level) return false;
  if (lang !== 'any' && !routePublishedLanguages(route).includes(lang)) return false;
  if (langMode === 'planned') {
    const planned = routePlannedLanguages(route);
    if (plannedLang !== 'any' ? !planned.includes(plannedLang) : !planned.length) return false;
  }
  if (sport !== 'all' && route.sport !== sport) return false;
  if (withStories && routeStatus(route) !== 'published') return false;
  if (region !== 'all' && route.region !== region) return false;
  if (collection !== 'all') {
    const chosen = collections.find((item) => item.slug === collection);
    if (!chosen || !(chosen.routes || []).includes(route.slug)) return false;
  }
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const searchableLangs = langMode === 'planned'
    ? [...routePublishedLanguages(route), ...routePlannedLanguages(route)]
    : routePublishedLanguages(route);
  const haystack = [
    route.name,
    route.location,
    route.region,
    route.subtitle,
    route.lede,
    route.overview,
    route.sport,
    route.surface,
    route.difficulty,
    ...(route.themes || []),
    ...searchableLangs.flatMap((code) => [code, I18n.languageName(code, 'en'), I18n.languageName(code)]),
  ].filter(Boolean).join(' ').toLocaleLowerCase();
  return terms.every((term) => haystack.includes(term));
}

export function filteredRoutes() {
  const list = routes.filter(matches);
  if (sort === 'short') list.sort((a, b) => (a.distanceM ?? Infinity) - (b.distanceM ?? Infinity));
  else if (sort === 'long') list.sort((a, b) => (b.distanceM ?? -1) - (a.distanceM ?? -1));
  else if (sort === 'stories') list.sort((a, b) => (b.stopCount || 0) - (a.stopCount || 0));
  else if (origin) list.sort((a, b) => (startOf(a) ? distanceKm(origin, startOf(a)) : 1e9) - (startOf(b) ? distanceKm(origin, startOf(b)) : 1e9));
  return list;
}

function grid(list) {
  if (!list.length) {
    const hasFilters = activeFilters().length > 0;
    const emptyBody = hasFilters
      ? I18n.t('flt_empty_filtered', 'No routes in the catalog match your current filters.')
      : I18n.t('flt_empty_query', 'Try another place, theme or route name.');
    return `<div class="empty-state catalogue-empty">${icon('search')}<div><strong>${escapeHtml(I18n.t('disc_no_routes', 'No matching routes'))}</strong><p>${escapeHtml(emptyBody)}</p><div class="catalogue-empty-actions">${hasFilters ? `<button type="button" class="button button-sm" data-clear-all>${escapeHtml(I18n.t('ctrl_reset_filters', 'Reset filters'))}</button>` : ''}<a class="text-link" href="/collections/" data-view="collections">${escapeHtml(I18n.t('ctrl_browse_collections', 'Browse collections'))} ${icon('arrow')}</a></div></div></div>`;
  }
  return list.map((route) => {
    const status = routeStatus(route);
    const statusLabel = status === 'published'
      ? I18n.t('disc_published', 'Published walk')
      : I18n.t('disc_preview', 'Preview listing');
    return `<div class="catalogue-card-wrap">${routeCard(route)}<div class="catalogue-card-status"><span class="chip ${status === 'published' ? 'is-published' : 'is-preview'}">${escapeHtml(statusLabel)}</span><span class="catalogue-card-langs">${icon('globe')}<span>${escapeHtml(routeLanguageStatusText(route))}</span></span></div></div>`;
  }).join('');
}

function persistFilterState() {
  const prefs = { ...filterParams() };
  if (query.trim()) prefs.q = query.trim();
  savePrefs(ROUTES_PREFS_KEY, prefs);
}

export function applyFilters({ persist = true, push = false } = {}) {
  if (!routes.length) return;
  if (persist) persistFilterState();
  const list = filteredRoutes();
  if (typeof document === 'undefined') return;
  const target = document.querySelector('#catalogue-grid');
  if (target) { target.innerHTML = grid(list); loadPreviewTiles(target); }
  document.dispatchEvent(new CustomEvent('catalogue:filtered', { detail: { slugs: list.map((route) => route.slug) } }));
  const count = document.querySelector('#catalogue-count');
  if (count) count.textContent = countText(list.length);
  syncControls();
  notify?.({ push });
}

function syncControls() {
  const set = (selector, value) => { const node = document.querySelector(selector); if (node && node.value !== value) node.value = value; };
  set('[data-filter="distance"]', distance); set('[data-filter="time"]', time); set('[data-filter="lang"]', lang);
  set('[data-filter="planned"]', plannedLang);
  set('[data-filter="sort"]', sort); set('[data-filter="collection"]', collection); set('[data-filter-region]', region);
  document.querySelectorAll('[data-filter="langMode"]').forEach((input) => {
    input.checked = input.value === langMode;
  });
  const plannedWrap = document.querySelector('[data-planned-wrap]');
  if (plannedWrap) plannedWrap.hidden = langMode !== 'planned';
  document.querySelectorAll('[data-filter-level]').forEach((button) => {
    const on = button.dataset.filterLevel === level;
    button.classList.toggle('is-active', on); button.setAttribute('aria-pressed', String(on));
  });
  document.querySelectorAll('[data-filter-sport]').forEach((button) => {
    const on = button.dataset.filterSport === sport;
    button.classList.toggle('is-active', on); button.setAttribute('aria-pressed', String(on));
  });
  const stories = document.querySelector('[data-filter-stories]');
  if (stories) stories.checked = withStories;
  const langNote = document.querySelector('#catalogue-lang-note');
  if (langNote) langNote.hidden = langMode !== 'planned';
  const chips = activeFilters();
  const resetBtn = document.querySelector('[data-filters-reset]');
  if (resetBtn) resetBtn.hidden = !chips.length;
  const bar = document.querySelector('#active-filters');
  if (bar) {
    const removeWord = I18n.t('flt_remove', 'Remove');
    bar.hidden = !chips.length;
    bar.innerHTML = chips.map(([key, label]) => `<button type="button" class="filter-pill" data-clear-filter="${escapeHtml(key)}" aria-label="${escapeHtml(removeWord)} ${escapeHtml(label)}">${escapeHtml(label)} <span aria-hidden="true">×</span></button>`).join('')
      + (chips.length ? `<button type="button" class="text-link" data-clear-all>${escapeHtml(I18n.t('ctrl_clear_all', 'Clear all filters'))}</button>` : '');
  }
}

export function setFilter(name, value) {
  const clean = String(value || '').trim().toLowerCase();
  if (name === 'distance') distance = Object.hasOwn(DISTANCES, clean) ? clean : 'any';
  if (name === 'time') time = Object.hasOwn(TIMES, clean) ? clean : 'any';
  if (name === 'level') level = Object.hasOwn(LEVELS, clean) && clean !== level ? clean : 'any';
  if (name === 'lang') lang = clean === 'any' || publishedLanguages().includes(clean) ? clean : 'any';
  if (name === 'langMode') {
    langMode = clean === 'planned' ? 'planned' : 'published';
    if (langMode !== 'planned') plannedLang = 'any';
  }
  if (name === 'planned') {
    if (plannedLanguages().includes(clean)) {
      plannedLang = clean;
      langMode = 'planned';
    } else {
      plannedLang = 'any';
    }
  }
  if (name === 'sort') sort = Object.hasOwn(SORTS, clean) ? clean : 'default';
  if (name === 'collection') collection = availableCollections().some((item) => item.slug === clean) ? clean : 'all';
  applyFilters({ persist: true, push: true });
}

function reset(name) {
  if (name === 'query') { query = ''; const input = document.querySelector('#catalogue-query'); if (input) input.value = ''; }
  if (name === 'sport') sport = 'all';
  if (name === 'region') region = 'all';
  if (name === 'collection') collection = 'all';
  if (name === 'stories') withStories = false;
  if (name === 'distance') distance = 'any';
  if (name === 'time') time = 'any';
  if (name === 'level') level = 'any';
  if (name === 'lang') lang = 'any';
  if (name === 'planned') { plannedLang = 'any'; langMode = 'published'; }
}

export function clearFilter(name) { reset(name); applyFilters({ persist: true, push: true }); }

export function clearAll() {
  for (const [key] of activeFilters()) reset(key);
  if (sort === 'default') clearPrefs(ROUTES_PREFS_KEY);
  applyFilters({ persist: sort !== 'default', push: true });
}

export function onChange(fn) { notify = fn; }
export const currentQuery = () => query;

export function setQuery(value, { push = false } = {}) { query = String(value || '').slice(0, 120); applyFilters({ persist: true, push }); }
export function setOrigin(value) {
  origin = value;
  applyFilters({ persist: false, push: false });
}
export function setSport(value) { sport = SPORTS.some((item) => item.id === value) ? value : 'all'; applyFilters({ persist: true, push: true }); }
export function setRegion(value) { region = routes.some((route) => route.region === value) ? value : 'all'; applyFilters({ persist: true, push: true }); }
export function setWithStories(value) { withStories = Boolean(value); applyFilters({ persist: true, push: true }); }

export function restoreSavedFilters(hasExplicitParams = false) {
  if (hasExplicitParams || !routes.length) return false;
  const saved = loadPrefs(ROUTES_PREFS_KEY);
  if (!saved) return false;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(saved)) {
    if (value != null && String(value).trim()) params.set(key, String(value));
  }
  const regions = [...new Set(routes.map((route) => route.region).filter(Boolean))].sort();
  const colList = availableCollections();
  const raw = (key) => String(params.get(key) || '').trim();
  const pick = (key, allowed) => { const v = raw(key).toLowerCase(); return allowed.includes(v) ? v : null; };
  query = raw('q').slice(0, 120);
  sport = pick('sport', SPORTS.map((item) => item.id)) || 'all';
  distance = pick('d', Object.keys(DISTANCES)) || 'any';
  time = pick('t', Object.keys(TIMES)) || 'any';
  level = pick('lv', Object.keys(LEVELS)) || 'any';
  sort = pick('sort', Object.keys(SORTS)) || 'default';
  withStories = ['1', 'true'].includes(raw('stories').toLowerCase());
  const rawRegion = raw('region').toLocaleLowerCase();
  region = regions.find((name) => name.toLocaleLowerCase() === rawRegion) || 'all';
  const rawCol = raw('collection').toLowerCase();
  collection = colList.find((item) => item.slug === rawCol)?.slug || 'all';
  lang = pick('lang', publishedLanguages()) || 'any';
  plannedLang = pick('planned', plannedLanguages()) || 'any';
  langMode = plannedLang !== 'any' || raw('lmode').toLowerCase() === 'planned' ? 'planned' : 'published';
  if (!query && !Object.keys(filterParams()).length) return false;
  if (typeof document !== 'undefined') {
    const input = document.querySelector('#catalogue-query');
    if (input) input.value = query;
  }
  applyFilters({ persist: false, push: false });
  return true;
}

export function setFilters(next) {
  const before = [query, region, collection, withStories].join('|');
  if (next.query != null) query = String(next.query).slice(0, 120);
  if (next.region != null) region = next.region;
  if (next.collection != null) collection = availableCollections().some((item) => item.slug === next.collection) ? next.collection : 'all';
  if (next.withStories != null) withStories = next.withStories;
  if ([query, region, collection, withStories].join('|') !== before) applyFilters({ persist: false, push: false });
}

export async function render(context = {}) {
  [routes, collections] = await Promise.all([Data.loadRoutes(), loadCollections().catch(() => [])]);
  const regions = [...new Set(routes.map((route) => route.region).filter(Boolean))].sort();
  const colList = availableCollections();
  const themes = [...new Set(routes.flatMap((route) => route.themes || []))];
  query = String(context.query ?? context.params?.get('q') ?? '').trim().slice(0, 120);
  origin = null;
  distance = 'any'; time = 'any'; level = 'any'; lang = 'any'; langMode = 'published'; plannedLang = 'any'; sort = 'default';
  sport = 'all'; region = 'all'; collection = 'all'; withStories = false;
  if (context.params) {
    const params = context.params;
    const raw = (key) => String(params.get(key) || '').trim();
    const pick = (key, allowed) => {
      const val = raw(key).toLowerCase();
      return allowed.includes(val) ? val : null;
    };
    sport = pick('sport', SPORTS.map((item) => item.id)) || 'all';
    distance = pick('d', Object.keys(DISTANCES)) || 'any';
    time = pick('t', Object.keys(TIMES)) || 'any';
    level = pick('lv', Object.keys(LEVELS)) || 'any';
    sort = pick('sort', Object.keys(SORTS)) || 'default';
    withStories = ['1', 'true'].includes(raw('stories').toLowerCase());
    const rawRegion = raw('region').toLocaleLowerCase();
    region = regions.find((name) => name.toLocaleLowerCase() === rawRegion) || 'all';
    const rawCol = raw('collection').toLowerCase();
    collection = colList.find((item) => item.slug === rawCol)?.slug || 'all';
    lang = pick('lang', publishedLanguages()) || 'any';
    plannedLang = pick('planned', plannedLanguages()) || 'any';
    langMode = plannedLang !== 'any' || raw('lmode').toLowerCase() === 'planned' ? 'planned' : 'published';
    if (!query && raw('theme')) {
      const matchedTheme = themes.find((name) => name.toLocaleLowerCase() === raw('theme').toLocaleLowerCase());
      if (matchedTheme) query = matchedTheme;
    }
  }
  const shown = filteredRoutes();
  const withStops = routes.filter((route) => routeStatus(route) === 'published').length;
  const pubLangs = publishedLanguages();
  const planLangs = plannedLanguages();
  const removeWord = I18n.t('flt_remove', 'Remove');
  const cLang = I18n.contentLangAttr();

  const search = `<form class="catalogue-search" role="search" aria-label="${escapeHtml(I18n.t('ctrl_search_routes', 'Search routes'))}" action="/routes/" data-catalogue-search>
  <label class="sr-only" for="catalogue-query">${escapeHtml(I18n.t('ctrl_search_ph', 'Search routes and places'))}</label>
  ${icon('search')}
  <input id="catalogue-query" type="search" name="q" placeholder="${escapeHtml(I18n.t('ctrl_search_ph', 'Search a place, route or theme'))}" autocomplete="off" list="catalogue-suggestions" value="${escapeHtml(query)}">
  <datalist id="catalogue-suggestions">${suggestions().map((name) => `<option value="${escapeHtml(name)}"></option>`).join('')}</datalist>
</form>`;
  const atlas = atlasMarkup(routes, { search });

  return `<div class="catalogue">
    <header class="catalogue-hero dither-band" data-dither="sand">
      <div>
        <p class="eyebrow eyebrow-mark"${cLang}>The Naarad atlas · ${routes.length} routes</p>
        <h1 class="display"${cLang}>Go where <br>stories live.</h1>
        <p class="lede"${cLang}>Search places and browse published routes across India. ${withStops} ${withStops === 1 ? 'route has' : 'routes have'} ordered stops with stories; the rest carry their route facts while stops are written.</p>
        ${I18n.localeNotice()}
      </div>
      ${atlas ? '' : search}
    </header>

    ${atlas}

    <div class="catalogue-body">
      <aside class="catalogue-filters" id="catalogue-filters" aria-label="${escapeHtml(I18n.t('ctrl_filter', 'Filters'))}">
        <h2 class="eyebrow">${escapeHtml(I18n.t('ctrl_filter', 'Filter'))}</h2>
        <fieldset>
          <legend>${escapeHtml(I18n.t('flt_activity', 'Activity'))}</legend>
          <div class="filter-chips" role="group">
            ${SPORTS.map((item) => `<button type="button" data-filter-sport="${item.id}" class="${item.id === sport ? 'is-active' : ''}" aria-pressed="${item.id === sport}">${escapeHtml(sportLabel(item))}</button>`).join('')}
          </div>
        </fieldset>
        <fieldset>
          <legend>${escapeHtml(I18n.t('flt_region', 'Region'))}</legend>
          <label class="sr-only" for="filter-region">${escapeHtml(I18n.t('flt_region', 'Region'))}</label>
          <select id="filter-region" data-filter-region>
            <option value="all">${escapeHtml(I18n.t('flt_all_regions', 'All regions'))}</option>
            ${regions.map((name) => `<option value="${escapeHtml(name)}" ${name === region ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
          </select>
        </fieldset>
        ${colList.length ? `<fieldset>
          <legend>${escapeHtml(I18n.t('flt_collection', 'Collection'))}</legend>
          <label class="sr-only" for="filter-collection">${escapeHtml(I18n.t('flt_collection', 'Collection'))}</label>
          <select id="filter-collection" data-filter="collection">
            <option value="all">${escapeHtml(I18n.t('flt_all_collections', 'All collections'))}</option>
            ${colList.map((item) => `<option value="${escapeHtml(item.slug)}" ${item.slug === collection ? 'selected' : ''}>${escapeHtml(item.title)}</option>`).join('')}
          </select>
        </fieldset>` : ''}
        <fieldset>
          <legend>${escapeHtml(I18n.t('flt_distance', 'Distance'))}</legend>
          <label class="sr-only" for="filter-distance">${escapeHtml(I18n.t('flt_distance', 'Distance'))}</label>
          <select id="filter-distance" data-filter="distance">
            <option value="any">${escapeHtml(I18n.t('flt_any_distance', 'Any distance'))}</option>
            ${Object.entries(DISTANCES).map(([key, band]) => `<option value="${key}" ${key === distance ? 'selected' : ''}>${escapeHtml(bandLabel(band))}</option>`).join('')}
          </select>
        </fieldset>
        <fieldset>
          <legend>${escapeHtml(I18n.t('flt_time', 'Time'))}</legend>
          <label class="sr-only" for="filter-time">${escapeHtml(I18n.t('flt_time', 'Time'))}</label>
          <select id="filter-time" data-filter="time">
            <option value="any">${escapeHtml(I18n.t('flt_any_time_short', 'Any time'))}</option>
            ${Object.entries(TIMES).map(([key, band]) => `<option value="${key}" ${key === time ? 'selected' : ''}>${escapeHtml(bandLabel(band))}</option>`).join('')}
          </select>
        </fieldset>
        <fieldset>
          <legend>${escapeHtml(I18n.t('flt_difficulty', 'Difficulty'))}</legend>
          <div class="filter-chips">
            ${Object.keys(LEVELS).map((key) => `<button type="button" data-filter-level="${key}" class="${key === level ? 'is-active' : ''}" aria-pressed="${key === level}">${escapeHtml(levelLabel(key))}</button>`).join('')}
          </div>
        </fieldset>
        ${pubLangs.length ? `<fieldset>
          <legend>${escapeHtml(I18n.t('flt_pub_audio_lang', 'Published audio language'))}</legend>
          <label class="sr-only" for="filter-lang">${escapeHtml(I18n.t('flt_pub_audio_lang', 'Published audio language'))}</label>
          <select id="filter-lang" data-filter="lang" aria-describedby="filter-lang-hint">
            <option value="any">${escapeHtml(I18n.t('flt_pub_audio_any', 'Any published language'))}</option>
            ${pubLangs.map((code) => `<option value="${code}" ${code === lang ? 'selected' : ''}>${escapeHtml(pubLangOptionLabel(code))}</option>`).join('')}
          </select>
          <p id="filter-lang-hint" class="data-note filter-hint">${escapeHtml(I18n.t('flt_pub_audio_hint', 'Matches only routes with live published stop stories (read aloud in browser).'))}</p>
        </fieldset>` : ''}
        ${planLangs.length ? `<fieldset>
          <legend>${escapeHtml(I18n.t('flt_lang_mode', 'Language mode'))}</legend>
          <div class="filter-mode-group">
            <label class="filter-radio">
              <input type="radio" name="catalogue-lang-mode" value="published" data-filter="langMode"${langMode === 'published' ? ' checked' : ''}>
              <span>${escapeHtml(I18n.t('flt_mode_published', 'Published only'))}</span>
            </label>
            <label class="filter-radio">
              <input type="radio" name="catalogue-lang-mode" value="planned" data-filter="langMode"${langMode === 'planned' ? ' checked' : ''}>
              <span>${escapeHtml(I18n.t('flt_mode_planned', 'Browse planned translations'))}</span>
            </label>
          </div>
          <div class="filter-planned-wrap" data-planned-wrap${langMode === 'planned' ? '' : ' hidden'}>
            <label class="sr-only" for="filter-planned">${escapeHtml(I18n.t('flt_planned_lang', 'Planned translation (not live)'))}</label>
            <select id="filter-planned" data-filter="planned" aria-describedby="catalogue-lang-note">
              <option value="any">${escapeHtml(I18n.t('flt_planned_any', 'Any planned language'))}</option>
              ${planLangs.map((code) => `<option value="${code}" ${code === plannedLang ? 'selected' : ''}>${escapeHtml(plannedLangOptionLabel(code))}</option>`).join('')}
            </select>
          </div>
        </fieldset>` : ''}
        <fieldset>
          <legend>${escapeHtml(I18n.t('flt_content', 'Content'))}</legend>
          <label class="filter-check">
            <input type="checkbox" data-filter-stories ${withStories ? 'checked' : ''}>
            <span>${escapeHtml(I18n.t('flt_has_stories', 'Has story stops'))}</span>
          </label>
        </fieldset>
        <button type="button" class="button button-sm" data-clear-all data-filters-reset${activeFilters().length ? '' : ' hidden'}>${escapeHtml(I18n.t('ctrl_reset_filters', 'Reset filters'))}</button>
        <p class="data-note"${cLang}>Route lines are shown only where a track or a published stop sequence exists.</p>
      </aside>

      <section class="catalogue-results">
        <div class="section-head">
          <div>
            <p class="eyebrow eyebrow-mark"${cLang}>Curated and community routes</p>
            <h2 class="section-title"><span id="catalogue-count" role="status">${escapeHtml(countText(shown.length))}</span></h2>
          </div>
          <div class="section-head-aside">
            <label class="sr-only" for="filter-sort">${escapeHtml(I18n.t('flt_sort', 'Sort routes'))}</label>
            <select id="filter-sort" data-filter="sort">
              ${Object.keys(SORTS).map((key) => `<option value="${key}" ${key === sort ? 'selected' : ''}>${escapeHtml(sortLabel(key))}</option>`).join('')}
            </select>
          </div>
        </div>
        <div id="active-filters" class="active-filters" aria-label="${escapeHtml(I18n.t('flt_active', 'Active filters'))}" ${activeFilters().length ? '' : 'hidden'}>${activeFilters().map(([key, label]) => `<button type="button" class="filter-pill" data-clear-filter="${escapeHtml(key)}" aria-label="${escapeHtml(removeWord)} ${escapeHtml(label)}">${escapeHtml(label)} <span aria-hidden="true">×</span></button>`).join('')}${activeFilters().length ? `<button type="button" class="text-link" data-clear-all>${escapeHtml(I18n.t('ctrl_clear_all', 'Clear all filters'))}</button>` : ''}</div>
        <p id="catalogue-lang-note" class="catalogue-lang-banner"${langMode === 'planned' ? '' : ' hidden'}>${escapeHtml(I18n.t('flt_planned_browse_note', 'Planned-language browse mode: these translations are listed as planned only and are not live yet. Published stop stories on each route remain in their published language.'))}</p>
        <div id="catalogue-grid" class="route-card-grid">${grid(shown)}</div>
      </section>
    </div>
  </div>`;
}

export const stylesheet = '/app/explore.css';

/** Both addresses are one catalogue, so both name /routes/ as canonical. */
export function meta() {
  // render() has just loaded the routes; the card shows the first one's photograph.
  const lead = routes[0];
  const withStops = routes.filter((route) => route.hasStops).length;
  return {
    title: 'All routes · Naarad',
    description: `Search ${routes.length} heritage walking routes across India. ${withStops} ${withStops === 1 ? 'has' : 'have'} ordered stops with a written story at each; the rest are listed with the facts known so far.`,
    path: '/routes/',
    hints: Seo.mapHints({ atlas: true }),
    card: {
      name: 'routes',
      eyebrow: 'The Naarad atlas',
      title: 'Go where stories live.',
      facts: [`${routes.length} routes across India`],
      photo: lead?.media?.card || lead?.media?.photo || null,
      route: null,
      alt: `Go where stories live: the Naarad route catalogue${lead ? `, set on a photograph from the ${lead.name}` : ''}.`,
    },
    schema: [Seo.breadcrumbs([['Routes', '/routes/']])],
  };
}
