import { escapeHtml } from './media.js';
import { icon } from './icons.js';
import * as Data from './data.js';
import { routePath, routeStatus, pilotRouteUrl } from './urls.js';
import { publicShareUrl } from './share.js';
import { loadPrefs, savePrefs, clearPrefs } from './filter-prefs.js';
import * as I18n from './i18n.js';

export const SHORTLIST_KEY = 'naarad.shortlist.v1';
export const ITINERARY_PREFS_KEY = 'naarad.filters.itinerary.v1';

const TIME_WINDOWS = {
  short: ['flt_time_short', 'Under 1 hour', 0, 59],
  mid: ['flt_time_mid', '1 to 3 hours', 60, 180],
  long: ['flt_time_long', 'Over 3 hours', 181, Infinity],
};

let memoryShortlist = [];

const isPrerender = () => Boolean(globalThis.__NAARAD_PRERENDER__);

export function availablePlaces(routes) {
  const locations = [...new Set(routes.map((route) => route.location).filter(Boolean))].sort();
  const locSet = new Set(locations);
  const regions = [...new Set(routes.map((route) => route.region).filter((name) => name && !locSet.has(name)))].sort();
  return { locations, regions };
}

export function availableLanguages(routes) {
  const present = new Set(routes.flatMap((route) => route.languages || []));
  return I18n.LANGUAGE_CODES.filter((code) => present.has(code));
}

export function matchCountText(count) {
  return `${count} ${count === 1 ? I18n.t('flt_match_one', 'matching route') : I18n.t('flt_match_many', 'matching routes')}`;
}

export function parseItineraryParams(params, routes) {
  const raw = (key) => String(params?.get?.(key) ?? params?.[key] ?? '').trim();
  const rawTime = raw('time').toLowerCase();
  const time = Object.hasOwn(TIME_WINDOWS, rawTime) ? rawTime : 'any';

  const { locations, regions } = availablePlaces(routes);
  const allPlaces = [...locations, ...regions];
  const rawPlace = raw('place').toLocaleLowerCase();
  const place = allPlaces.find((name) => name.toLocaleLowerCase() === rawPlace) || 'all';

  const langs = availableLanguages(routes);
  const rawLang = raw('lang').toLowerCase();
  const lang = langs.includes(rawLang) ? rawLang : 'any';

  return { time, place, lang };
}

export function toParams(state) {
  const out = {};
  if (state.time && state.time !== 'any') out.time = state.time;
  if (state.place && state.place !== 'all') out.place = state.place;
  if (state.lang && state.lang !== 'any') out.lang = state.lang;
  return out;
}

export function matchItinerary(routes, { time = 'any', place = 'all', lang = 'any' } = {}) {
  const byPlaceAndLang = routes.filter((route) => {
    if (place !== 'all' && route.location !== place && route.region !== place) return false;
    if (lang !== 'any' && !(route.languages || []).includes(lang)) return false;
    return true;
  });
  if (time === 'any') return { matches: byPlaceAndLang, omittedUnmeasured: 0 };
  const [, , low, high] = TIME_WINDOWS[time];
  const omittedUnmeasured = byPlaceAndLang.filter((route) => route.durationMin == null).length;
  const matches = byPlaceAndLang.filter((route) => route.durationMin != null && route.durationMin >= low && route.durationMin <= high);
  return { matches, omittedUnmeasured };
}

export function languageSummary(route) {
  const published = Data.publishedLanguages(route).map((code) => I18n.languageName(code));
  const planned = Data.plannedLanguages(route).map((code) => I18n.languageName(code));
  if (published.length) {
    const base = `${published.join(', ')} ${I18n.t('lang_published', 'published')}`;
    return planned.length ? `${base} (${planned.join(', ')} ${I18n.t('lang_planned', 'planned')})` : base;
  }
  if (planned.length) return `${I18n.t('lang_listed_label', 'Listed')}: ${planned.join(', ')} (${I18n.t('lang_planned', 'planned')})`;
  return I18n.t('lang_not_listed', 'Language not listed');
}

export function readShortlist(routes = null) {
  if (isPrerender()) return [];
  let list = memoryShortlist;
  try {
    const raw = globalThis.localStorage?.getItem(SHORTLIST_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed.filter((slug) => typeof slug === 'string');
    }
  } catch {}
  const deduped = [...new Set(list)];
  if (!routes) return deduped;
  const known = new Set(routes.map((route) => route.slug));
  return deduped.filter((slug) => known.has(slug));
}

function writeShortlist(slugs) {
  const next = [...new Set(slugs.filter((slug) => typeof slug === 'string'))];
  memoryShortlist = next;
  if (isPrerender()) return next;
  try { globalThis.localStorage?.setItem(SHORTLIST_KEY, JSON.stringify(next)); } catch {}
  return next;
}

export function toggleShortlist(slug, routes = null) {
  if (routes && !routes.some((route) => route.slug === slug)) return false;
  const current = readShortlist(routes);
  const exists = current.includes(slug);
  const next = exists ? current.filter((item) => item !== slug) : [...current, slug];
  writeShortlist(next);
  return !exists;
}

export function removeShortlist(slug, routes = null) {
  const next = readShortlist(routes).filter((item) => item !== slug);
  writeShortlist(next);
  return next;
}

export function clearShortlist() {
  writeShortlist([]);
  return [];
}

export function shortlistRoutes(routes) {
  const bySlug = new Map(routes.map((route) => [route.slug, route]));
  return readShortlist(routes).map((slug) => bySlug.get(slug)).filter(Boolean);
}

export function shortlistShareText(routes, origin = 'https://naarad.io') {
  const items = shortlistRoutes(routes);
  if (!items.length) return '';
  if (items.length === 1) return publicShareUrl(routePath(items[0].slug), origin) || '';
  return items
    .map((route) => `${route.name}: ${publicShareUrl(routePath(route.slug), origin) || ''}`)
    .filter(Boolean)
    .join('\n');
}

export function renderResults(routes, state) {
  const { matches, omittedUnmeasured } = matchItinerary(routes, state);
  const saved = new Set(readShortlist(routes));
  const publishedSet = new Set(routes.flatMap((route) => Data.publishedLanguages(route)));
  const cLang = I18n.contentLangAttr();
  if (!matches.length) {
    return `<div class="empty-state itinerary-empty">${icon('search')}<div><strong>${escapeHtml(I18n.t('disc_no_match', 'No routes match this plan'))}</strong><p${cLang}>${omittedUnmeasured ? `${omittedUnmeasured} ${omittedUnmeasured === 1 ? 'route' : 'routes'} in this area have unmeasured durations and were omitted from timed results.` : 'Try widening your time window, place or language.'}</p><button type="button" class="button button-sm" data-itinerary-reset>${escapeHtml(I18n.t('ctrl_reset_finder', 'Reset finder'))}</button></div></div>`;
  }
  const plannedNote = state.lang && state.lang !== 'any' && !publishedSet.has(state.lang)
    ? `<p class="data-note">${escapeHtml(I18n.t('lang_planned_only_note', 'Published route stories are currently in English only. Routes below list this language as planned.'))}</p>`
    : '';
  const omittedNote = omittedUnmeasured
    ? `<p class="data-note"${cLang}>${omittedUnmeasured} additional ${omittedUnmeasured === 1 ? 'route has' : 'routes have'} unmeasured duration and ${omittedUnmeasured === 1 ? 'is' : 'are'} not shown under a timed filter.</p>`
    : '';
  return `${plannedNote}${omittedNote}<ul class="itinerary-results">${matches.map((route) => {
    const inList = saved.has(route.slug);
    const status = routeStatus(route);
    const duration = Data.formatDuration(route.durationMin) || I18n.t('disc_not_measured', Data.NOT_MEASURED);
    const distance = Data.formatDistance(route.distanceM) || I18n.t('disc_not_measured', Data.NOT_MEASURED);
    const href = routePath(route.slug);
    const pilotHref = pilotRouteUrl(route);
    return `<li class="itinerary-item">
      <div class="itinerary-item-copy">
        <div class="itinerary-item-head">
          <a class="itinerary-item-title" href="${href}" data-route="${escapeHtml(route.slug)}"${cLang}>${escapeHtml(route.name)}</a>
          <span class="chip">${escapeHtml(status === 'published' ? I18n.t('disc_published', 'Published walk') : I18n.t('disc_preview', 'Preview listing'))}</span>
        </div>
        <p class="data-note"${cLang}>${escapeHtml(route.location || route.region || 'Location not listed')}</p>
        <p class="itinerary-item-facts">
          <span>${icon('clock')}${escapeHtml(duration)}</span>
          <span>${icon('walk')}${escapeHtml(distance)}</span>
          <span>${icon('pin')}${route.stopCount ? `${route.stopCount} ${escapeHtml(I18n.t('flt_stops_word', 'stops'))}` : escapeHtml(I18n.t('disc_stops_unpub', 'Stops not published'))}</span>
          <span>${icon('globe')}${escapeHtml(languageSummary(route))}</span>
        </p>
      </div>
      <div class="itinerary-item-actions">
        <button type="button" class="button button-sm${inList ? ' is-saved' : ''}" data-shortlist-toggle="${escapeHtml(route.slug)}" aria-pressed="${inList}">${icon('bookmark')} <span>${escapeHtml(inList ? I18n.t('ctrl_in_shortlist', 'In shortlist') : I18n.t('ctrl_shortlist', 'Shortlist'))}</span></button>
        <button type="button" class="button button-sm" data-action="copy-link" data-share-url="${escapeHtml(href)}">${icon('link')} <span>${escapeHtml(I18n.t('ctrl_copy_link', 'Copy link'))}</span></button>
        <a class="text-link" href="${escapeHtml(pilotHref)}">${escapeHtml(I18n.t('ctrl_open_app', 'Open visitor app'))} ${icon('arrow')}</a>
      </div>
    </li>`;
  }).join('')}</ul>`;
}

export function renderShortlist(routes) {
  const items = shortlistRoutes(routes);
  const cLang = I18n.contentLangAttr();
  if (!items.length) {
    return `<div class="itinerary-shortlist-empty"><p class="data-note"${cLang}>Shortlist routes to compare real durations and share direct links. Saved locally on this device with no sign-in required.</p></div>`;
  }
  const measured = items.filter((route) => route.durationMin != null);
  const totalMin = measured.reduce((sum, route) => sum + route.durationMin, 0);
  const timeNote = measured.length === items.length
    ? `Combined measured duration: ${Data.formatDuration(totalMin)}`
    : measured.length
      ? `${Data.formatDuration(totalMin)} across ${measured.length} of ${items.length} routes (${items.length - measured.length} not yet measured)`
      : 'Route durations not yet measured';
  return `<div class="itinerary-shortlist-head">
    <div><strong>${escapeHtml(I18n.t('ctrl_local_shortlist', 'Your local shortlist'))} (${items.length})</strong><p class="data-note"${cLang}>${escapeHtml(timeNote)}</p></div>
    <div class="itinerary-shortlist-controls">
      <button type="button" class="button button-sm" data-shortlist-share>${icon('share')} <span>${escapeHtml(I18n.t('ctrl_share_links', 'Share links'))}</span></button>
      <button type="button" class="text-link" data-shortlist-clear>${escapeHtml(I18n.t('ctrl_clear_shortlist', 'Clear shortlist'))}</button>
    </div>
  </div>
  <ol class="itinerary-shortlist-list">
    ${items.map((route) => {
      const href = routePath(route.slug);
      return `<li>
        <div${cLang}>
          <a href="${href}" data-route="${escapeHtml(route.slug)}"><b>${escapeHtml(route.name)}</b></a>
          <small>${escapeHtml(route.location || route.region || 'Location not listed')} · ${escapeHtml(Data.formatDuration(route.durationMin) || I18n.t('disc_not_measured', Data.NOT_MEASURED))}</small>
        </div>
        <div class="itinerary-shortlist-item-actions">
          <button type="button" class="button button-sm" data-action="copy-link" data-share-url="${escapeHtml(href)}">${icon('link')} <span>${escapeHtml(I18n.t('ctrl_copy_link', 'Copy link'))}</span></button>
          <button type="button" class="icon-button" data-shortlist-remove="${escapeHtml(route.slug)}" aria-label="${escapeHtml(I18n.t('flt_remove', 'Remove'))} ${escapeHtml(route.name)}">${icon('trash')}</button>
        </div>
      </li>`;
    }).join('')}
  </ol>`;
}

export function renderFinder(routes, state) {
  const { locations, regions } = availablePlaces(routes);
  const langs = availableLanguages(routes);
  const publishedSet = new Set(routes.flatMap((route) => Data.publishedLanguages(route)));
  const { matches } = matchItinerary(routes, state);
  const hasFilter = Object.keys(toParams(state)).length > 0;
  const cLang = I18n.contentLangAttr();
  return `<section class="itinerary-finder" id="itinerary-finder" aria-labelledby="itinerary-title">
    <div class="section-head">
      <div>
        <p class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('disc_finder_eyebrow', 'Itinerary finder'))}</p>
        <h2 class="section-title" id="itinerary-title">${escapeHtml(I18n.t('disc_finder_title', 'Match a walk to your time and place.'))}</h2>
      </div>
      <div class="section-head-aside">
        <p${cLang}>Filters use published catalog fields only. Unmeasured routes are marked rather than estimated, and your shortlist stays on this device with no sign-in.</p>
      </div>
    </div>
    <form class="itinerary-controls" aria-label="${escapeHtml(I18n.t('disc_finder_eyebrow', 'Itinerary finder filters'))}" data-itinerary-form>
      <label class="field">
        <span>${escapeHtml(I18n.t('disc_time', 'Available time'))}</span>
        <select id="itinerary-time" data-itinerary="time">
          <option value="any"${state.time === 'any' ? ' selected' : ''}>${escapeHtml(I18n.t('disc_any_time', 'Any time (includes unmeasured)'))}</option>
          ${Object.entries(TIME_WINDOWS).map(([key, [tKey, fallback]]) => `<option value="${key}"${state.time === key ? ' selected' : ''}>${escapeHtml(I18n.t(tKey, fallback))}</option>`).join('')}
        </select>
      </label>
      <label class="field">
        <span>${escapeHtml(I18n.t('disc_place', 'City or region'))}</span>
        <select id="itinerary-place" data-itinerary="place">
          <option value="all"${state.place === 'all' ? ' selected' : ''}>${escapeHtml(I18n.t('disc_all_places', 'All places'))}</option>
          ${locations.length ? `<optgroup label="${escapeHtml(I18n.t('flt_cities_places', 'Cities and places'))}">${locations.map((name) => `<option value="${escapeHtml(name)}"${state.place === name ? ' selected' : ''}>${escapeHtml(name)}</option>`).join('')}</optgroup>` : ''}
          ${regions.length ? `<optgroup label="${escapeHtml(I18n.t('flt_regions', 'Regions'))}">${regions.map((name) => `<option value="${escapeHtml(name)}"${state.place === name ? ' selected' : ''}>${escapeHtml(name)}</option>`).join('')}</optgroup>` : ''}
        </select>
      </label>
      ${langs.length ? `<label class="field">
        <span>${escapeHtml(I18n.t('disc_lang', 'Language listed'))}</span>
        <select id="itinerary-lang" data-itinerary="lang">
          <option value="any"${state.lang === 'any' ? ' selected' : ''}>${escapeHtml(I18n.t('disc_any_lang', 'Any language'))}</option>
          ${langs.map((code) => `<option value="${code}"${state.lang === code ? ' selected' : ''}>${escapeHtml(I18n.languageName(code))} (${escapeHtml(publishedSet.has(code) ? I18n.t('lang_published', 'published') : I18n.t('lang_planned', 'planned'))})</option>`).join('')}
        </select>
      </label>` : ''}
      <div class="itinerary-control-meta">
        <span id="itinerary-count" role="status" class="data-note">${escapeHtml(matchCountText(matches.length))}</span>
        <button type="button" class="text-link" data-itinerary-reset${hasFilter ? '' : ' hidden'}>${escapeHtml(I18n.t('ctrl_reset_finder', 'Reset finder'))}</button>
      </div>
    </form>
    <div id="itinerary-shortlist" class="itinerary-shortlist">${renderShortlist(routes)}</div>
    <div id="itinerary-results-wrap">${renderResults(routes, state)}</div>
  </section>`;
}

export function loadItineraryPrefs(routes) {
  const saved = loadPrefs(ITINERARY_PREFS_KEY);
  return saved ? parseItineraryParams(saved, routes) : null;
}

export function saveItineraryPrefs(state) {
  savePrefs(ITINERARY_PREFS_KEY, toParams(state));
}

export function clearItineraryPrefs() {
  clearPrefs(ITINERARY_PREFS_KEY);
}
