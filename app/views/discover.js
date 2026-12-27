/* Explore: where a visitor starts when they do not yet know which route they want. Themes, collections and
   a few routes to begin with, and a way into the all-routes map. The searchable catalogue is a different page,
   /routes/; this one has no filters of its own. */

import { escapeHtml, picture } from '../media.js';
import { icon } from '../icons.js';
import * as Data from '../data.js';
import { routeCard } from './home.js';
import { themeTiles } from './explore.js';
import { strip as collectionStrip } from './collection.js';
import { cataloguePath, sectionPath } from '../urls.js';
import * as Seo from '../seo.js';
import * as Itinerary from '../itinerary.js';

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
  if (count) count.textContent = `${matches.length} ${matches.length === 1 ? 'matching route' : 'matching routes'}`;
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
  return `<div class="discover">
    <header class="catalogue-hero dither-band" data-dither="sand">
      <div>
        <p class="eyebrow eyebrow-mark">Explore</p>
        <h1 class="display">Find your <br>next walk.</h1>
        <p class="lede">Start from a theme, a collection or the map. ${routes.length} routes across India, and the ones with stories are marked.</p>
      </div>
      <div class="discover-entry">
        <form class="catalogue-search discover-search" role="search" aria-label="Search routes" action="/routes/">
          <label class="sr-only" for="discover-query">Search places, routes and themes</label>
          ${icon('search')}
          <input id="discover-query" type="search" name="q" placeholder="Search a place, route or theme" autocomplete="off">
          <button type="submit" class="button button-primary button-sm">Search</button>
        </form>
        <p class="discover-actions">
          <a class="button button-primary" href="/routes/" data-view="routes">Browse all routes ${icon('arrow')}</a>
          <a class="button" href="/routes/#atlas" data-view="routes">${icon('map')} See the map</a>
        </p>
      </div>
    </header>

    ${tiles.length ? `<section class="explore-tiles" aria-label="Start from a theme">
      ${tiles.map((tile) => `<a class="explore-tile" href="${cataloguePath(tile.theme, '/routes/')}" data-view="routes">
        ${picture(tile.photo, { sizes: '(max-width: 760px) 45vw, 190px', alt: '', ratio: '4 / 3' })}
        <span class="explore-tile-label">${escapeHtml(tile.theme)}<small>${tile.n} ${tile.n === 1 ? 'route' : 'routes'}</small></span>
      </a>`).join('')}
    </section>` : ''}

    ${Itinerary.renderFinder(routes, itineraryState)}

    ${collections}

    <section class="discover-featured" aria-labelledby="featured-title">
      <div class="section-head"><div><p class="eyebrow eyebrow-mark">Begin here</p><h2 class="section-title" id="featured-title">Routes with a story.</h2></div>
      </div>
      <div class="route-card-grid is-three">${featured(routes).map((route) => routeCard(route)).join('')}</div>
    </section>

    <section class="discover-portals" aria-labelledby="discover-portals-title">
      <div class="section-head"><div><p class="eyebrow eyebrow-mark">Optional sign-in</p><h2 class="section-title" id="discover-portals-title">Browse free, or sign in for your role.</h2></div></div>
      <div class="portal-card-grid">
        <article class="portal-card">
          <p class="eyebrow">Visitors</p>
          <h3>Sync your journey</h3>
          <p>Explore any published route free as a guest, or sign in on the visitor app to sync saved walks and notes.</p>
          <div class="portal-card-actions">
            <a class="button button-sm" href="https://app.naarad.io/journey/?accounts=on">Visitor sign-in ${icon('arrow')}</a>
            <a class="text-link" href="https://app.naarad.io/explore/">Open visitor app ${icon('arrow')}</a>
          </div>
        </article>
        <article class="portal-card">
          <p class="eyebrow">Creators</p>
          <h3>Draft and submit stories</h3>
          <p>Try the local drafting workspace in this browser, or sign in to Creator Studio to submit stories for review.</p>
          <div class="portal-card-actions">
            <a class="button button-sm" href="https://app.naarad.io/creators/?accounts=on">Creator Studio sign-in ${icon('arrow')}</a>
            <a class="text-link" href="${sectionPath('creators')}" data-view="creators">Open drafting space ${icon('arrow')}</a>
          </div>
        </article>
        <article class="portal-card">
          <p class="eyebrow">Venue partners</p>
          <h3>Museums and exhibitions</h3>
          <p>Read the QR visitor setup guide or sign in to view and export anonymous walk counts for your venue.</p>
          <div class="portal-card-actions">
            <a class="button button-sm" href="https://app.naarad.io/venue/?account=on">Venue partner portal ${icon('arrow')}</a>
            <a class="text-link" href="${sectionPath('venues')}" data-view="venues">Venue partner guide ${icon('arrow')}</a>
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
