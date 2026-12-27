/* Explore: where a visitor starts when they do not yet know which route they want. Themes, collections and
   a few routes to begin with, and a way into the all-routes map. The searchable catalogue is a different page,
   /routes/; this one has no filters of its own. */

import { escapeHtml, picture } from '../media.js';
import { icon } from '../icons.js';
import * as Data from '../data.js';
import { routeCard } from './home.js';
import { themeTiles } from './explore.js';
import { strip as collectionStrip } from './collection.js';
import { cataloguePath, sectionPath, pilotExploreUrl, PILOT_VISITOR_SIGNIN, PILOT_CREATOR_SIGNIN, PILOT_VENUE_PORTAL } from '../urls.js';
import * as Seo from '../seo.js';
import * as Itinerary from '../itinerary.js';
import * as I18n from '../i18n.js';

export const stylesheet = '/app/explore.css';

let cachedRoutes = [];
let itineraryState = { time: 'any', place: 'all', lang: 'any' };
let notifyChange = null;

const featured = (routes) => [...routes].sort((a, b) => Number(b.hasStops) - Number(a.hasStops)).slice(0, 3);

export const itineraryParams = () => Itinerary.toParams(itineraryState);
export function onItineraryChange(fn) { notifyChange = fn; }

function paintItinerary({ persist = true, push = false } = {}) {
  if (!cachedRoutes.length) return;
  if (persist) Itinerary.saveItineraryPrefs(itineraryState);
  if (typeof document === 'undefined') return;
  const { matches } = Itinerary.matchItinerary(cachedRoutes, itineraryState);
  const count = document.querySelector('#itinerary-count');
  if (count) count.textContent = Itinerary.matchCountText(matches.length);
  const results = document.querySelector('#itinerary-results-wrap');
  if (results) results.innerHTML = Itinerary.renderResults(cachedRoutes, itineraryState);
  const shortlist = document.querySelector('#itinerary-shortlist');
  if (shortlist) shortlist.innerHTML = Itinerary.renderShortlist(cachedRoutes);
  const set = (selector, value) => { const el = document.querySelector(selector); if (el && el.value !== value) el.value = value; };
  set('[data-itinerary="time"]', itineraryState.time);
  set('[data-itinerary="place"]', itineraryState.place);
  set('[data-itinerary="lang"]', itineraryState.lang);
  const reset = document.querySelector('.itinerary-control-meta [data-itinerary-reset]');
  if (reset) reset.hidden = Object.keys(itineraryParams()).length === 0;
  notifyChange?.({ push });
}

export function setItineraryFilter(name, value) {
  const next = Itinerary.parseItineraryParams({ ...itineraryState, [name]: value }, cachedRoutes);
  itineraryState = next;
  paintItinerary({ persist: true, push: true });
}

export function resetItinerary() {
  itineraryState = { time: 'any', place: 'all', lang: 'any' };
  Itinerary.clearItineraryPrefs();
  paintItinerary({ persist: false, push: true });
}

export function restoreItinerary(hasExplicitParams = false) {
  if (!cachedRoutes.length) return;
  if (!hasExplicitParams) {
    const saved = Itinerary.loadItineraryPrefs(cachedRoutes);
    if (saved && Object.keys(Itinerary.toParams(saved)).length) {
      itineraryState = saved;
      paintItinerary({ persist: false, push: false });
      return;
    }
  }
  paintItinerary({ persist: false, push: false });
}

export function toggleShortlistItem(slug) {
  const added = Itinerary.toggleShortlist(slug, cachedRoutes);
  paintItinerary({ persist: false, push: false });
  return added;
}

export function removeShortlistItem(slug) {
  Itinerary.removeShortlist(slug, cachedRoutes);
  paintItinerary({ persist: false, push: false });
}

export function clearShortlistItems() {
  Itinerary.clearShortlist();
  paintItinerary({ persist: false, push: false });
}

export function shareShortlistText(origin) {
  return Itinerary.shortlistShareText(cachedRoutes, origin);
}

export async function render(context = {}) {
  const routes = await Data.loadRoutes();
  cachedRoutes = routes;
  itineraryState = Itinerary.parseItineraryParams(context?.params, routes);
  const tiles = themeTiles(routes);
  const collections = await collectionStrip();
  const cLang = I18n.contentLangAttr();
  const appExplore = pilotExploreUrl();
  return `<div class="discover">
    <header class="catalogue-hero dither-band" data-dither="sand">
      <div>
        <p class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('disc_eyebrow', 'Explore'))}</p>
        <h1 class="display">${escapeHtml(I18n.t('disc_title', 'Find your next walk.'))}</h1>
        <p class="lede"${cLang}>Start from a theme, a collection or the map. ${routes.length} routes across India, and the ones with stories are marked.</p>
        ${I18n.localeNotice()}
      </div>
      <div class="discover-entry">
        <form class="catalogue-search discover-search" role="search" aria-label="${escapeHtml(I18n.t('ctrl_search_routes', 'Search routes'))}" action="/routes/">
          <label class="sr-only" for="discover-query">${escapeHtml(I18n.t('ctrl_search_ph', 'Search places, routes and themes'))}</label>
          ${icon('search')}
          <input id="discover-query" type="search" name="q" placeholder="${escapeHtml(I18n.t('ctrl_search_ph', 'Search a place, route or theme'))}" autocomplete="off">
          <button type="submit" class="button button-primary button-sm">${escapeHtml(I18n.t('ctrl_search', 'Search'))}</button>
        </form>
        <p class="discover-actions">
          <a class="button button-primary" href="/routes/" data-view="routes">${escapeHtml(I18n.t('ctrl_browse_all', 'Browse all routes'))} ${icon('arrow')}</a>
          <a class="button" href="/routes/#atlas" data-view="routes">${icon('map')} ${escapeHtml(I18n.t('ctrl_see_map', 'See the map'))}</a>
        </p>
      </div>
    </header>

    ${tiles.length ? `<section class="explore-tiles" aria-label="${escapeHtml(I18n.t('disc_themes_aria', 'Start from a theme'))}"${cLang}>
      ${tiles.map((tile) => `<a class="explore-tile" href="${cataloguePath(tile.theme, '/routes/')}" data-view="routes">
        ${picture(tile.photo, { sizes: '(max-width: 760px) 45vw, 190px', alt: '', ratio: '4 / 3' })}
        <span class="explore-tile-label">${escapeHtml(tile.theme)}<small>${tile.n} ${tile.n === 1 ? 'route' : 'routes'}</small></span>
      </a>`).join('')}
    </section>` : ''}

    ${Itinerary.renderFinder(routes, itineraryState)}

    <div${cLang}>${collections}</div>

    <section class="discover-featured" aria-labelledby="featured-title"${cLang}>
      <div class="section-head"><div><p class="eyebrow eyebrow-mark">Begin here</p><h2 class="section-title" id="featured-title">Routes with a story.</h2></div>
      </div>
      <div class="route-card-grid is-three">${featured(routes).map((route) => routeCard(route)).join('')}</div>
    </section>

    <section class="discover-portals" aria-labelledby="discover-portals-title">
      <div class="section-head"><div><p class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('disc_signin_eyebrow', 'Optional sign-in'))}</p><h2 class="section-title" id="discover-portals-title">${escapeHtml(I18n.t('disc_signin_title', 'Browse free, or sign in for your role.'))}</h2></div></div>
      <div class="portal-card-grid">
        <article class="portal-card">
          <p class="eyebrow">${escapeHtml(I18n.t('disc_visitors', 'Visitors'))}</p>
          <h3${cLang}>Explore as a guest</h3>
          <p${cLang}>Browse any published route free with no sign-in. Walk recaps stay on your device; cross-device sync is planned.</p>
          <div class="portal-card-actions">
            <a class="button button-sm" href="${PILOT_VISITOR_SIGNIN}">${escapeHtml(I18n.t('ctrl_visitor_signin', 'Visitor sign-in'))} ${icon('arrow')}</a>
            <a class="text-link" href="${escapeHtml(appExplore)}">${escapeHtml(I18n.t('ctrl_open_app', 'Open visitor app'))} ${icon('arrow')}</a>
          </div>
        </article>
        <article class="portal-card">
          <p class="eyebrow">${escapeHtml(I18n.t('nav_creators', 'Creators'))}</p>
          <h3${cLang}>Draft and submit stories</h3>
          <p${cLang}>Try the local drafting workspace in this browser, or sign in to Creator Studio to submit stories for review.</p>
          <div class="portal-card-actions">
            <a class="button button-sm" href="${PILOT_CREATOR_SIGNIN}">${escapeHtml(I18n.t('ctrl_creator_signin', 'Creator Studio sign-in'))} ${icon('arrow')}</a>
            <a class="text-link" href="${sectionPath('creators')}" data-view="creators">${escapeHtml(I18n.t('ctrl_draft_space', 'Open drafting space'))} ${icon('arrow')}</a>
          </div>
        </article>
        <article class="portal-card">
          <p class="eyebrow">${escapeHtml(I18n.t('venue_eyebrow', 'Venue partners'))}</p>
          <h3${cLang}>Museums and exhibitions</h3>
          <p${cLang}>Use the guide to set up a public QR sign for a published route today. Venue accounts and analytics are planned.</p>
          <div class="portal-card-actions">
            <a class="button button-sm" href="${PILOT_VENUE_PORTAL}">${escapeHtml(I18n.t('ctrl_venue_portal_short', 'Venue partner portal'))} ${icon('arrow')}</a>
            <a class="text-link" href="${sectionPath('venues')}" data-view="venues">${escapeHtml(I18n.t('ctrl_venue_guide', 'Venue partner guide'))} ${icon('arrow')}</a>
          </div>
        </article>
      </div>
    </section>
  </div>`;
}

export async function meta() {
  const routes = await Data.loadRoutes();
  const lead = featured(routes)[0];
  return {
    title: 'Explore · Naarad',
    description: `Find a heritage walk across India: start from a theme, a hand-picked collection or the map of all ${routes.length} routes.`,
    path: '/explore/',
    card: {
      name: 'explore',
      eyebrow: 'Explore',
      title: 'Find your next walk.',
      facts: [`${routes.length} routes across India`],
      photo: lead?.media?.card || lead?.media?.photo || null,
      route: null,
      alt: `Find your next walk: Naarad's Explore page${lead ? `, set on a photograph from the ${lead.name}` : ''}.`,
    },
    schema: [Seo.breadcrumbs([['Explore', '/explore/']])],
  };
}
