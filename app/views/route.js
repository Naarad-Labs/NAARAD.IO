/* Route detail: the editorial header, the working map, the stop being read,
   the stop rail, and the elevation profile.

   Desktop lays these out as a three-column workspace. The phone composition
   (route.css) turns the same state into a map with a bottom sheet. Both read
   one route object and one selected stop; there is only ever one map. */

import { picture, creditText, escapeHtml, photoPath, getPhoto } from '../media.js';
import { icon } from '../icons.js';
import * as Data from '../data.js';
import { routePreview, elevationProfile } from '../previews.js';
import { elevationSamples } from '../elevation-model.js';
import * as Journey from '../journey-store.js';
import * as Offline from '../offline-bundles.js';
import { ORIGIN, routePath, sectionPath, absoluteUrl, pilotRouteUrl, routeStatus, safeReturnPath, PILOT_VISITOR_SIGNIN, PILOT_CREATOR_SIGNIN } from '../urls.js';
import * as Seo from '../seo.js';
import { routeDrawPath } from '../route-draw.js';
import * as I18n from '../i18n.js';

const HERO_SIZES = '(max-width: 1023px) 100vw, 56vw';

/* The bar under the header links to the sections of this one page (#section-<id>).
   It is navigation, not a tab widget: every section is on the page at once. */
const TABS = [
  { id: 'overview', label: 'Overview', icon: 'file' },
  { id: 'stops', label: 'Stops', icon: 'pin' },
  { id: 'stories', label: 'Stories', icon: 'headphones' },
  { id: 'terrain', label: 'Terrain', icon: 'terrain' },
  { id: 'map', label: 'Map', icon: 'map' },
];

function offlineState(route) {
  const entry = Journey.getDownloads().find((item) => item.slug === route.slug);
  return entry
    ? { value: I18n.t('route_offline_saved', 'Saved offline'), label: `${entry.sizeLabel} · tap to remove`, state: 'saved' }
    : { value: I18n.t('route_offline_dl', 'Download for offline'), label: 'Page, text and photos. No map tiles or audio.', state: 'idle' };
}

function measured(name, route, raw, shown, label) {
  if (Data.isUnmeasured(route, raw)) return { icon: name, value: I18n.t('disc_not_measured', Data.NOT_MEASURED), label, muted: true };
  return { icon: name, value: shown, label: '' };
}

function difficultyText(value) {
  const clean = String(value || '').toLowerCase();
  if (clean === 'easy') return I18n.t('flt_easy', 'Easy');
  if (clean === 'moderate') return I18n.t('flt_moderate', 'Moderate');
  if (clean === 'hard') return I18n.t('flt_hard', 'Hard');
  return Data.formatDifficulty(value);
}

function factRow(route) {
  const publishedLangs = Data.publishedLanguages(route);
  const plannedLangs = Data.plannedLanguages(route);
  const languageFact = publishedLangs.length
    ? {
      icon: 'globe',
      value: publishedLangs.map((code) => I18n.languageName(code)).join(', '),
      label: plannedLangs.length
        ? `${I18n.t('lang_planned_label', 'Planned')}: ${plannedLangs.map((code) => I18n.languageName(code)).join(', ')}`
        : I18n.t('lang_stories_published', 'Published stories'),
    }
    : {
      icon: 'globe',
      value: I18n.t('disc_stops_unpub', 'Stops not published'),
      label: I18n.t('lang_none_published', 'No story language published yet'),
      muted: true,
    };

  const facts = [
    { icon: 'pin', value: route.location || 'India', label: '' },
    measured('clock', route, route.durationMin, Data.formatDuration(route.durationMin), I18n.t('route_duration', 'Duration')),
    measured('walk', route, route.distanceM, Data.formatDistance(route.distanceM), I18n.t('flt_distance', 'Distance')),
    { icon: 'flag', value: route.stopCount ? `${route.stopCount} ${I18n.t('flt_stops_word', 'stops')}` : null, label: '' },
    { icon: 'gauge', value: difficultyText(route.difficulty), label: I18n.t('flt_difficulty', 'Difficulty') },
    { icon: 'terrain', value: Data.terrainLabel(route), label: I18n.t('route_terrain', 'Terrain') },
    Offline.enabled()
      ? { icon: 'download', button: true, ...offlineState(route) }
      : { icon: 'download', value: I18n.t('route_offline_bundle', 'Offline bundle'), label: I18n.t('route_offline_unavail', 'Not yet available'), muted: true },
    languageFact,
  ].filter((fact) => fact.value);

  return `<div class="route-facts">
    ${facts.map((fact) => fact.button ? `<div class="metric">
      <button type="button" class="metric-button" data-action="offline" data-state="${fact.state}">
        ${icon(fact.icon)}
        <span class="metric-text"><b>${escapeHtml(fact.value)}</b><span>${escapeHtml(fact.label)}</span></span>
      </button>
    </div>` : `<div class="metric${fact.muted ? ' is-muted' : ''}">
      ${icon(fact.icon)}
      <span class="metric-text"><b>${escapeHtml(fact.value)}</b>${fact.label ? `<span>${escapeHtml(fact.label)}</span>` : ''}</span>
    </div>`).join('')}
  </div>`;
}

/** Up to four more photographs beside the hero photograph; each opens the lightbox. Empty when the route has no others. */
function routeMosaic(route) {
  const tiles = routePhotos(route).filter((photo) => photo.id !== route.media?.photo).slice(0, 4);
  if (!tiles.length) return '';
  return `<div class="route-mosaic is-${tiles.length}" data-photo-set>
    ${tiles.map((photo, number) => `<button type="button" class="mosaic-tile" data-photo-open="${escapeHtml(photo.id)}" data-photo-caption="${escapeHtml(photo.caption)}" data-photo-alt="${escapeHtml(photo.caption)}" aria-label="Open photograph ${number + 1} of ${tiles.length}: ${escapeHtml(photo.caption)}">
      ${picture(photo.id, { sizes: '(max-width: 1023px) 25vw, 180px', alt: photo.caption, ratio: '1 / 1' })}
    </button>`).join('\n    ')}
  </div>`;
}

/** One photograph per stop that has one, with a range to scrub through them; app/main.js moves the stop. Needs two or more. */
function routeScrubber(route, selected) {
  const stops = (route.stops || []).filter((stop) => stop.photo && getPhoto(stop.photo));
  if (stops.length < 2) return '';
  const total = stops.length;
  const current = Math.max(0, stops.findIndex((stop) => stop.order === selected));
  const text = (index) => `Stop ${stops[index].order} of ${route.stops.length}: ${stops[index].name}`;
  return `<section class="route-scrubber" aria-labelledby="scrubber-title">
    <h2 class="sr-only" id="scrubber-title">Scrub along the route by stop photograph</h2>
    <div class="scrubber-stage">
      ${stops.map((stop, index) => `<figure class="scrubber-frame" data-scrubber-order="${stop.order}" data-scrubber-name="${escapeHtml(stop.name)}"${index === current ? '' : ' hidden'}>
        ${picture(stop.photo, { sizes: '(max-width: 1023px) 100vw, 640px', alt: `${stop.name}, stop ${index + 1} of ${total}`, ratio: '16 / 9' })}
        <figcaption><b>${escapeHtml(stop.name)}</b></figcaption>
      </figure>`).join('\n      ')}
    </div>
    <input type="range" class="scrubber-range" data-scrubber min="1" max="${total}" step="1" value="${current + 1}" data-scrubber-orders="[${stops.map((stop) => stop.order).join(',')}]" aria-label="Scrub along the route by stop" aria-valuetext="${escapeHtml(text(current))}">
  </section>`;
}

/** The route's line over the hero photograph, drawn in by CSS. Decorative: the map is where the route is read. */
function routeLine(route) {
  const d = routeDrawPath(route.geometry?.coordinates);
  return d ? `<svg class="route-draw" viewBox="0 0 100 60" aria-hidden="true" focusable="false"><path d="${d}" pathLength="1"/></svg>` : '';
}

function hero(route) {
  const mosaic = routeMosaic(route);
  const cLang = I18n.contentLangAttr();
  return `<header class="route-hero">
    <div class="route-hero-copy">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="${sectionPath('routes')}" data-view="routes">${escapeHtml(I18n.t('nav_routes', 'Routes'))}</a>${icon('chevron')}
        <span${cLang}>${escapeHtml(route.region || 'India')}</span>${icon('chevron')}
        <b aria-current="page"${cLang}>${escapeHtml(route.name)}</b>
      </nav>
      <h1 id="route-title"${cLang}>${escapeHtml(route.name)}</h1>
      ${route.subtitle ? `<p class="route-subtitle"${cLang}>${escapeHtml(route.subtitle)}</p>` : ''}
      ${route.lede ? `<p class="route-lede"${cLang}>${escapeHtml(route.lede)}</p>` : ''}
      ${I18n.localeNotice()}
      <div class="route-byline">
        <span class="byline-mark" aria-hidden="true"><img src="/Images/cropped_logo.png" alt=""></span>
        <span class="byline-copy">
          <small>Curated by</small>
          <b>Naarad editorial</b>
          <span>No creator narration published yet</span>
        </span>
      </div>
    </div>
    <div class="route-hero-media${mosaic ? ' has-mosaic' : ''}">
      <div class="route-hero-main">
      ${route.media?.photo
    ? picture(route.media.photo, {
      sizes: HERO_SIZES,
      alt: `${route.name}, ${route.location || ''}`,
      priority: true, credit: true, className: 'route-hero-photo torn-left',
    })
    : '<div class="route-hero-photo photo photo-missing"></div>'}
      ${routeLine(route)}
      ${route.subtitle ? `<p class="note-plain note-over-photo route-hero-note">${escapeHtml(route.themes?.[0] || 'A living story')}. <br>Walk it slowly.</p>` : ''}
      <span class="pin-chip route-hero-place">${icon('pin')}${escapeHtml(route.location || 'India')}</span>
      </div>
      ${mosaic}
    </div>
  </header>`;
}

function walkedButton(route) {
  const walked = Journey.isWalked(route.slug);
  return `<button type="button" class="button button-sm stop-rail-all stop-rail-walked" data-action="walked" aria-pressed="${walked}">${icon('footprints')} <span>${escapeHtml(walked ? I18n.t('ctrl_walked_undo', 'Marked as walked · undo') : I18n.t('ctrl_walked', 'Mark as walked'))}</span></button>`;
}

function tabBar(route, selected = 0) {
  const saved = Journey.isSaved(route.slug);
  const tabs = TABS.filter((tab) => tab.id !== 'stops' || route.stops.length);
  const shareHref = routePath(route.slug, selected && selected !== route.stops[0]?.order ? selected : null);
  return `<div class="route-bar">
    <nav class="route-tabs" aria-label="${escapeHtml(I18n.t('route_sections', 'Route sections'))}">
      ${tabs.map((tab, index) => `<a href="#section-${tab.id}" data-tab="${tab.id}"${index === 0 ? ' aria-current="location"' : ''}>${icon(tab.icon)}<span>${escapeHtml(I18n.t(`tab_${tab.id}`, tab.label))}</span></a>`).join('')}
    </nav>
    <div class="route-bar-actions">
      <button type="button" class="button button-sm route-share-btn" data-action="share" data-share-url="${escapeHtml(shareHref)}" aria-label="${escapeHtml(I18n.t('ctrl_share', 'Share route'))}">${icon('share')} <span>${escapeHtml(I18n.t('ctrl_share', 'Share'))}</span></button>
      <button type="button" class="button button-sm route-copy-link" data-action="copy-link" data-share-url="${escapeHtml(shareHref)}" aria-label="${escapeHtml(I18n.t('ctrl_copy_route_link', 'Copy route link'))}">${icon('link')} <span>${escapeHtml(I18n.t('ctrl_copy_link', 'Copy link'))}</span></button>
      <button type="button" class="button button-sm${saved ? ' is-saved' : ''}" data-action="save" aria-pressed="${saved}">${icon('bookmark')} <span>${escapeHtml(saved ? I18n.t('ctrl_saved', 'Saved') : I18n.t('ctrl_save', 'Save'))}</span></button>
      ${route.stops.length ? `<button type="button" class="button button-primary button-sm" data-action="start" aria-label="${escapeHtml(I18n.t('route_listen_first', 'Listen from stop 1'))}">${icon('headphones')} ${escapeHtml(I18n.t('ctrl_listen', 'Listen'))}</button>` : ''}
    </div>
  </div>`;
}

function stopPanel(route, stop) {
  const cLang = I18n.contentLangAttr();
  if (!stop) {
    return `<section class="stop-panel" id="section-stories">
      <div class="empty-state">${icon('sparkle')}<div>
        <strong>${escapeHtml(I18n.t('disc_stops_unpub', 'Stops are not published for this route'))}</strong>
        <p${cLang}>This route is in the catalogue, but no one has published its ordered stops yet. Routes with stops show each one here, with its story.</p>
      </div></div>
    </section>`;
  }

  const minutes = Math.max(1, Math.round(stop.story.length / 900));
  return `<section class="stop-panel" id="section-stories" data-stop="${stop.order}">
    <div class="stop-panel-head">
      <p class="eyebrow eyebrow-mark">Stop ${stop.order} of ${route.stopCount}</p>
      <div class="stop-panel-meta">
        <span>${minutes} min read</span>
        <span class="stop-lang">${icon('globe')} ${escapeHtml(I18n.languageName('en'))}</span>
      </div>
    </div>
    <h2 class="stop-title"${cLang}>${escapeHtml(stop.name)}</h2>
    <p class="stop-tagline"${cLang}>${escapeHtml(stop.tagline)}</p>
    <p class="stop-summary"${cLang}>${escapeHtml(stop.summary)}</p>

    <div class="stop-media">
      ${picture(stop.photo, { sizes: '(max-width: 1023px) 100vw, 520px', alt: stop.name, ratio: '16 / 9' })}
      <button type="button" class="stop-play" data-action="listen" data-stop="${stop.order}">
        <span class="stop-play-mark">${icon('play')}</span>
        <span>${escapeHtml(I18n.t('route_listen_story', 'Listen to this story'))}</span>
      </button>
      <span class="stop-media-note">${escapeHtml(creditText(stop.photo))}</span>
    </div>

    <div class="stop-tabs" role="tablist" aria-label="${escapeHtml(I18n.t('route_stop_detail', 'Stop detail'))}">
      <button type="button" role="tab" id="stop-tab-transcript" aria-controls="stop-panel-transcript" aria-selected="true" tabindex="0" data-stop-tab="transcript">${escapeHtml(I18n.t('route_tab_transcript', 'Transcript'))}</button>
      <button type="button" role="tab" id="stop-tab-place" aria-controls="stop-panel-place" aria-selected="false" tabindex="-1" data-stop-tab="place">${escapeHtml(I18n.t('route_tab_place', 'About the place'))}</button>
      <button type="button" role="tab" id="stop-tab-related" aria-controls="stop-panel-related" aria-selected="false" tabindex="-1" data-stop-tab="related">${escapeHtml(I18n.t('route_tab_related', 'Related stops'))}</button>
    </div>
    <div class="stop-tab-panel" id="stop-panel-transcript" role="tabpanel" aria-labelledby="stop-tab-transcript" data-stop-panel="transcript">
      <blockquote class="stop-quote"${cLang}>${icon('quote')}<p>${escapeHtml(stop.story)}</p></blockquote>
      <p class="data-note"${cLang}>Text written for Naarad. Narration is read aloud by your device until a creator recording is published for this stop.</p>
    </div>
    <div class="stop-tab-panel" id="stop-panel-place" role="tabpanel" aria-labelledby="stop-tab-place" data-stop-panel="place" hidden>
      <dl class="stop-facts">
        <div><dt>${escapeHtml(I18n.t('route_dist_along', 'Distance along route'))}</dt><dd>${escapeHtml(Data.formatDistance(stop.distanceM) || '—')}</dd></div>
        <div><dt>${escapeHtml(I18n.t('route_elevation', 'Elevation'))}</dt><dd>${stop.elevationM != null ? `${stop.elevationM} m` : escapeHtml(I18n.t('route_not_sampled', 'Not sampled'))}</dd></div>
        <div><dt>${escapeHtml(I18n.t('route_coordinates', 'Coordinates'))}</dt><dd>${stop.lat.toFixed(4)}, ${stop.lng.toFixed(4)}</dd></div>
      </dl>
    </div>
    <div class="stop-tab-panel" id="stop-panel-related" role="tabpanel" aria-labelledby="stop-tab-related" data-stop-panel="related" hidden>
      <ul class="stop-related">
        ${route.stops.filter((other) => other.order !== stop.order).slice(0, 3).map((other) => `<li>
          <button type="button" data-select-stop="${other.order}"${cLang}><b>${other.order}. ${escapeHtml(other.name)}</b><span>${escapeHtml(other.tagline)}</span></button>
        </li>`).join('')}
      </ul>
    </div>
  </section>`;
}

const practicalCache = new Map();

async function loadPractical(route) {
  if (route?.source !== 'editorial') return null;
  if (practicalCache.has(route.slug)) return practicalCache.get(route.slug);
  try {
    const response = await fetch(`/content/practical/${encodeURIComponent(route.slug)}.json`, { cache: 'no-cache' });
    const data = response.ok ? await response.json() : null;
    practicalCache.set(route.slug, data);
    return data;
  } catch {
    return null;
  }
}

function stopRail(route, selected) {
  if (!route.stops.length) return '';
  const duration = Data.formatDuration(route.durationMin);
  const cLang = I18n.contentLangAttr();
  return `<aside class="stop-rail" id="section-stops" aria-labelledby="stops-heading">
    <div class="stop-rail-head">
      <h2 id="stops-heading" class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('route_all_stops', 'All stops'))} (${route.stopCount})</h2>
      <span class="chip">${duration ? `${escapeHtml(duration)} · ` : ''}${escapeHtml(I18n.t('route_in_order', 'In route order'))}</span>
    </div>
    <ol class="stop-list">
      ${route.stops.map((stop) => `<li class="stop-row">
        <button type="button" class="stop-item${stop.order === selected ? ' is-active' : ''}" data-select-stop="${stop.order}" aria-current="${stop.order === selected}">
          <span class="stop-index">${stop.order}</span>
          <span class="stop-thumb">${picture(stop.photo, { sizes: '72px', alt: '', ratio: '1 / 1' })}</span>
          <span class="stop-item-copy">
            <b${cLang}>${escapeHtml(stop.name)}</b>
            <small${cLang}>${escapeHtml(stop.tagline)}</small>
            <span class="stop-item-meta">${icon('walk')}${escapeHtml(Data.formatDistance(stop.distanceM) || '')}</span>
            <span class="stop-playing-tag" hidden>${escapeHtml(I18n.t('route_playing', 'Playing'))}</span>
          </span>
        </button>
        <button type="button" class="stop-item-play" data-action="listen" data-stop="${stop.order}" aria-label="Listen to ${escapeHtml(stop.name)}">${icon('play')}</button>
      </li>`).join('')}
    </ol>
    <button type="button" class="button button-sm stop-rail-all" data-action="listen-all">${icon('headphones')} ${escapeHtml(I18n.t('ctrl_listen_all', 'Listen to all stops'))}</button>
    ${walkedButton(route)}
  </aside>`;
}

function mapPanel(route) {
  const walkable = (route.stops || []).filter((stop) => Number.isFinite(stop.lat) && Number.isFinite(stop.lng)).length >= 2;
  return `<section class="map-panel" id="section-map">
    <div class="map-frame">
      <div id="map" class="route-map" role="application" aria-label="Map of ${escapeHtml(route.name)}">
        ${routePreview(route, { width: 560, height: 620, numbered: true, className: 'map-placeholder' })}
      </div>
      <div class="map-controls">
        <button type="button" class="map-control" data-map="in" aria-label="${escapeHtml(I18n.t('map_zoom_in', 'Zoom in'))}">${icon('plus')}</button>
        <button type="button" class="map-control" data-map="out" aria-label="${escapeHtml(I18n.t('map_zoom_out', 'Zoom out'))}">${icon('minus')}</button>
        <button type="button" class="map-control" data-map="locate" aria-label="${escapeHtml(I18n.t('map_locate', 'Show my location'))}">${icon('locate')}</button>
      </div>
      <div class="map-toolbar">
        <button type="button" class="map-control" data-map="layers" aria-pressed="true">${icon('layers')}<span>${escapeHtml(I18n.t('map_satellite', 'Satellite'))}</span></button>
        <button type="button" class="map-control" data-map="fit">${icon('compass')}<span>${escapeHtml(I18n.t('map_fit', 'Fit route'))}</span></button>
        ${walkable ? `<button type="button" class="map-control" data-map="walk" aria-pressed="false">${icon('footprints')}<span>${escapeHtml(I18n.t('map_walk', 'Walk'))}</span></button>` : ''}
        <button type="button" class="map-control" data-map="fullscreen" disabled title="Map controls are loading">${icon('map')}<span>${escapeHtml(I18n.t('map_fullscreen', 'Full screen'))}</span></button>
      </div>
      <p class="map-note script">Stories at every stop</p>
      ${walkable ? '<p class="map-walk-status" data-walk-status role="status"></p>' : ''}
    </div>
    ${route.hasGeometry || route.startLat != null ? `<dialog class="route-map-dialog" data-route-map-dialog aria-labelledby="route-map-dialog-title">
      <header class="route-map-dialog-head">
        <h2 id="route-map-dialog-title">${escapeHtml(route.name)}</h2>
        <button type="button" class="button button-sm" data-map-dialog-close>${escapeHtml(I18n.t('map_close', 'Close map'))}</button>
      </header>
      <div class="route-map-dialog-content" data-map-dialog-content>
        <p class="data-note" data-map-dialog-empty hidden>${escapeHtml(I18n.t('disc_stops_unpub', 'Stops are not published for this route.'))}</p>
      </div>
    </dialog>` : ''}
  </section>`;
}

/** The profile with a cursor and a readout: pointer or arrow keys move along the walk (app/elevation-cursor.js). */
function elevationCursor(route, profile) {
  const samples = (route.elevation?.samples || []).map((sample) => [Math.round(sample.d), Math.round(sample.e * 10) / 10]);
  return `<div class="elevation-wrap" tabindex="0" role="group" aria-label="Elevation profile. Use the left and right arrow keys to move along the walk." data-elevation="${escapeHtml(JSON.stringify(samples))}">
    <div class="elevation-plot">${profile}<span class="elevation-cursor" hidden></span></div>
    <p class="elevation-readout data-note">Hover, touch or use the arrow keys to read the height at any point.</p>
  </div>`;
}

function glance(route) {
  const samples = elevationSamples(route);
  const profile = samples.length >= 3 ? elevationProfile(route, { width: 760, height: 168 }) : "";
  const elevationControl = profile && samples.length >= 2 ? `<label class="elevation-control">
        <span>${escapeHtml(I18n.t('route_dist_along', 'Distance along route'))}</span>
        <input type="range" data-elevation-range min="${samples[0].d}" max="${samples.at(-1).d}" step="${Math.max(1, Math.round((samples.at(-1).d - samples[0].d) / 1000))}" value="${samples[0].d}" aria-describedby="elevation-range-readout">
        <output id="elevation-range-readout" data-elevation-output aria-live="polite"></output>
      </label>` : '';

  const notMeasured = I18n.t('disc_not_measured', Data.NOT_MEASURED);
  const gap = (value) => (Data.isUnmeasured(route, value) ? notMeasured : null);
  return `<section class="route-glance" id="section-terrain">
    <div class="glance-facts">
      <h2 class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('route_glance', 'Route at a glance'))}</h2>
      <div class="metric-row">
        ${[['walk', Data.formatDistance(route.distanceM) || gap(route.distanceM), I18n.t('flt_distance', 'Distance')],
    ['clock', Data.formatDuration(route.durationMin) || gap(route.durationMin), I18n.t('route_duration', 'Duration')],
    ['pin', route.stopCount ? `${route.stopCount}` : null, I18n.t('tab_stops', 'Stops')],
    ['gauge', difficultyText(route.difficulty), I18n.t('flt_difficulty', 'Difficulty')],
    ['terrain', Data.terrainLabel(route), I18n.t('route_terrain', 'Terrain')],
    ['flag', route.ascentM != null ? `${route.ascentM} m` : gap(route.ascentM), I18n.t('route_ascent', 'Ascent')]]
    .filter(([, value]) => value)
    .map(([name, value, label]) => `<div class="metric${value === notMeasured ? ' is-muted' : ''}">${icon(name)}<span class="metric-text"><b>${escapeHtml(value)}</b><span>${escapeHtml(label)}</span></span></div>`).join('')}
      </div>
      ${route.surface ? `<p class="data-note"${I18n.contentLangAttr()}>${escapeHtml(route.surface)}.</p>` : ''}
      <p class="glance-actions">${route.geometry?.coordinates?.length ? `<button type="button" class="button button-sm" data-action="gpx">${icon('download')} ${escapeHtml(I18n.t('ctrl_gpx', 'Download GPX file'))}</button>` : ''}<button type="button" class="button button-sm" data-action="copy-link" data-share-url="${escapeHtml(routePath(route.slug))}">${icon('link')} <span>${escapeHtml(I18n.t('ctrl_copy_route_link', 'Copy route link'))}</span></button><button type="button" class="text-link" data-action="print">${escapeHtml(I18n.t('ctrl_print', 'Print this route'))}</button></p>
    </div>
    <div class="glance-elevation">
      <div class="glance-elevation-head">
        <h3 class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('route_elev_profile', 'Elevation profile'))}</h3>
        ${route.elevation ? `<span class="chip">${escapeHtml(route.elevation.source)}</span>` : ''}
      </div>
      ${elevationControl}${profile ? elevationCursor(route, profile) : `<div class="empty-state">${icon('terrain')}<div>
        <strong>${escapeHtml(I18n.t('route_no_elev', 'No elevation profile yet'))}</strong>
        <p${I18n.contentLangAttr()}>This route has no sampled heights, so no profile is drawn.</p></div></div>`}
    </div>
  </section>`;
}

function overview(route) {
  const cLang = I18n.contentLangAttr();
  return `<section class="route-overview" id="section-overview">
    <div class="overview-copy">
      <h2 class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('route_about', 'About this route'))}</h2>
      <p${cLang}>${escapeHtml(route.overview || route.lede || 'This route is published with its headline facts. Its description has not been written yet.')}</p>
      ${route.themes?.length ? `<div class="chip-list"${cLang}>${route.themes.map((theme) => `<span class="chip">${escapeHtml(theme)}</span>`).join('')}</div>` : ''}
    </div>
    <div class="overview-geometry">
      <h3 class="eyebrow">${escapeHtml(I18n.t('route_map_line', 'The line on the map'))}</h3>
      <p class="data-note"${cLang}>${escapeHtml(route.geometry?.note || (route.hasGeometry ? 'A recorded track.' : 'No route line has been published for this route.'))}</p>
    </div>
  </section>`;
}

/** Every licensed photograph the route has: its own, then each stop's. Three or more make a strip. */
export function routePhotos(route) {
  const seen = new Set();
  const out = [];
  const add = (id, caption) => {
    if (!id || seen.has(id) || !getPhoto(id)) return;
    seen.add(id);
    out.push({ id, caption });
  };
  add(route.photo, route.name);
  add(route.cardPhoto, route.name);
  for (const stop of route.stops || []) add(stop.photo, stop.name);
  return out;
}

function photoStrip(route) {
  const photos = routePhotos(route);
  if (photos.length < 3) return '';
  return `<section class="route-photos" id="section-photos" aria-labelledby="photos-title">
    <div class="section-head"><div><p class="eyebrow eyebrow-mark">Photographs</p><h2 class="section-title" id="photos-title">${photos.length} photographs along the way</h2></div></div>
    <ul class="photo-strip" data-photo-set>
      ${photos.map((photo, number) => `<li><button type="button" class="photo-strip-item" data-photo-open="${escapeHtml(photo.id)}" data-photo-caption="${escapeHtml(photo.caption)}" data-photo-alt="${escapeHtml(photo.caption)}" aria-label="Open photograph ${number + 1} of ${photos.length}: ${escapeHtml(photo.caption)}">
        ${picture(photo.id, { sizes: '(max-width: 760px) 60vw, 220px', alt: photo.caption, ratio: '4 / 3' })}
      </button></li>`).join('')}
    </ul>
  </section>`;
}

/** Collections this route belongs to, as links. Nothing when it is in none. */
async function inCollections(route) {
  const { collectionsWith } = await import('./collection.js');
  const found = await collectionsWith(route.slug);
  if (!found.length) return '';
  return `<section class="route-collections" aria-labelledby="in-collections">
    <h2 class="eyebrow eyebrow-mark" id="in-collections">${escapeHtml(I18n.t('route_in_collections', 'In collections'))}</h2>
    <ul class="chip-list"${I18n.contentLangAttr()}>${found.map((collection) => `<li><a class="chip" href="/collections/${encodeURIComponent(collection.slug)}/" data-view="collections">${escapeHtml(collection.title)}</a></li>`).join('')}</ul>
  </section>`;
}

async function relatedSection(route) {
  const related = await Data.relatedRoutes(route, 3);
  if (!related.length) return '';
  const { routeCard } = await import('./home.js');
  return `<section class="route-related">
    <div class="section-head">
      <div><p class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('route_compare', 'Compare routes'))}</p><h2 class="section-title"${I18n.contentLangAttr()}>Nearby, and next.</h2></div>
      <div class="section-head-aside"><a class="button button-sm" href="${sectionPath('routes')}" data-view="routes">${escapeHtml(I18n.t('route_view_all', 'View All Routes'))} ${icon('arrow')}</a></div>
    </div>
    <div class="route-card-grid is-three">${related.map((candidate) => routeCard(candidate)).join('')}</div>
  </section>`;
}

function routeAccess(route, practical, selected = 0, from = null) {
  const gt = practical?.gettingThere;
  const details = [];
  if (practical?.site?.hours) details.push(['Site hours', practical.site.hours]);
  if (gt?.nearestStation?.name) details.push(['Nearest rail station', gt.nearestStation.name]);
  if (gt?.nearestAirport?.name) details.push(['Nearest airport', gt.nearestAirport.name]);
  if (gt?.localTransport?.summary) details.push(['Local transport', gt.localTransport.summary]);
  if (route.surface) details.push(['Surface', route.surface]);

  const status = routeStatus(route);
  const appHref = pilotRouteUrl(route, { stop: selected });
  const returnHref = safeReturnPath(from, ORIGIN, sectionPath('routes'));
  const cLang = I18n.contentLangAttr();
  const offlineNote = Offline.enabled()
    ? 'Offline bundles on this browser save the page, text and photos only; map tiles and audio are excluded.'
    : 'Downloadable offline map packs and recorded audio bundles are not part of this public release.';

  return `<section class="route-access" id="section-access" aria-labelledby="access-title">
    <div class="route-access-head">
      <h2 id="access-title" class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('access_eyebrow', 'Access and offline use'))}</h2>
      <span class="chip">${escapeHtml(status === 'published' ? I18n.t('disc_published', 'Published walk') : I18n.t('disc_preview', 'Preview listing'))}</span>
    </div>
    <div class="route-access-grid">
      <div class="route-access-card">
        <h3>${escapeHtml(I18n.t('access_getting', 'Getting there and on-site access'))}</h3>
        ${status === 'preview' ? `<p class="data-note">${escapeHtml(I18n.t('disc_preview_note', 'Preview listing: stops and stories are not yet published for this route.'))}</p>` : ''}
        ${details.length
    ? `<dl class="stop-facts"${cLang}>${details.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>`
    : `<p>${escapeHtml(I18n.t('access_no_details', 'Transit, entry and opening-hour details are not yet published for this route. Check local site hours before setting out.'))}</p>`}
        <p class="data-note">${escapeHtml(I18n.t('access_not_surveyed', 'Step-free and wheelchair accessibility have not been surveyed for this route. Open this page in any browser with no sign-in required.'))}</p>
        <div class="route-portal-actions">
          <a class="button button-primary button-sm" data-pilot-route-link href="${escapeHtml(appHref)}">${escapeHtml(I18n.t('ctrl_open_route_app', 'Open route in visitor app'))} ${icon('arrow')}</a>
          <a class="button button-sm" href="${escapeHtml(returnHref)}"${returnHref === sectionPath('routes') ? ' data-view="routes"' : ''}>${escapeHtml(I18n.t('ctrl_back_routes', 'Back to public routes'))}</a>
          <a class="text-link" href="${PILOT_VISITOR_SIGNIN}">${escapeHtml(I18n.t('ctrl_visitor_signin', 'Visitor sign-in'))} ${icon('arrow')}</a>
        </div>
      </div>
      <div class="route-access-card">
        <h3>${escapeHtml(I18n.t('access_offline', 'What works offline'))}</h3>
        <ul class="route-access-list">
          <li><b>${escapeHtml(I18n.t('access_off_yes', 'Available offline after opening online:'))}</b> <span${cLang}>cached route page, published stop stories, device read-aloud of written text, and locally saved bookmarks or journal notes.</span></li>
          <li><b>${escapeHtml(I18n.t('access_off_live', 'Requires a live connection:'))}</b> <span${cLang}>interactive map tiles and optional account sign-in on app.naarad.io.</span></li>
          <li><b>${escapeHtml(I18n.t('access_off_no', 'Not yet available:'))}</b> <span${cLang}>${escapeHtml(offlineNote)}</span></li>
        </ul>
      </div>
    </div>
  </section>`;
}

function routePortals() {
  const cLang = I18n.contentLangAttr();
  return `<section class="route-portals" aria-labelledby="route-portals-title">
    <h2 id="route-portals-title" class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('disc_signin_eyebrow', 'Optional sign-in'))}</h2>
    <div class="route-portal-grid">
      <article class="route-portal-card">
        <h3${cLang}>Keep walking as a guest, or sync your journey</h3>
        <p${cLang}>Routes stay free to read and save on this device. Sign in on the visitor app if you want to sync across devices.</p>
        <div class="route-portal-actions">
          <a class="button button-sm" href="${PILOT_VISITOR_SIGNIN}">${escapeHtml(I18n.t('ctrl_visitor_signin', 'Visitor sign-in'))} ${icon('arrow')}</a>
          <a class="text-link" href="${sectionPath('journey')}" data-view="journey">${escapeHtml(I18n.t('ctrl_open_journey', 'Open My Journey'))} ${icon('arrow')}</a>
        </div>
      </article>
      <article class="route-portal-card">
        <h3${cLang}>Contribute a local story</h3>
        <p${cLang}>Draft a stop story in this browser or sign in to Creator Studio to submit drafts for review.</p>
        <div class="route-portal-actions">
          <a class="button button-sm" href="${PILOT_CREATOR_SIGNIN}">${escapeHtml(I18n.t('ctrl_creator_signin', 'Creator Studio sign-in'))} ${icon('arrow')}</a>
          <a class="text-link" href="${sectionPath('creators')}" data-view="creators">${escapeHtml(I18n.t('ctrl_draft_space', 'Open drafting space'))} ${icon('arrow')}</a>
        </div>
      </article>
    </div>
  </section>`;
}

export async function render(context) {
  const route = context.route;
  const selected = context.stop || route.stops[0]?.order || 0;
  const [related, collected, practical] = await Promise.all([relatedSection(route), inCollections(route), loadPractical(route)]);

  return `<article class="route-page" data-route="${escapeHtml(route.slug)}">
    ${hero(route)}
    ${factRow(route)}
    ${routeScrubber(route, selected)}
    ${tabBar(route, selected)}
    <div class="route-workspace">
      ${mapPanel(route)}
      ${route.stops.length ? '<p class="sr-only" role="status" data-stop-status></p>' : ''}
      ${stopPanel(route, Data.getStop(route, selected))}
      ${stopRail(route, selected)}
    </div>
    ${glance(route)}
    ${overview(route)}
    ${routeAccess(route, practical, selected, context.from)}
    ${photoStrip(route)}
    ${collected}
    ${routePortals()}
    ${related}
  </article>`;
}

export const stylesheet = '/app/route.css';

/**
 * Only a route with published stops has content of its own. The rest are
 * catalogue rows and recorded tracks with a headline fact or two: their pages
 * stay reachable and linked, but are kept out of search (see meta) until a
 * route gets its stops and its text.
 */
const isStub = (route) => !route.hasStops;

/**
 * The distance a snippet or share card may state. A catalogue row has none
 * measured (discover/seed-tours.json carries no distance for it), and a number
 * added there that nobody measured must not reach a snippet; a recorded
 * track's is its GPS length.
 */
const statedDistance = (route) => (route.source === 'catalogue' ? null : Data.formatDistance(route.distanceM));

/** One line about the route that is true of it, for search results and cards. */
function summary(route) {
  if (route.lede) return route.lede;
  const place = route.location || route.region || 'India';
  const distance = statedDistance(route);
  const length = distance ? `, ${distance} long` : '';
  if (route.source === 'track') {
    return `A route recorded on the ground in ${place}${length}. Its line is on the map; its stops and stories have not been published yet.`;
  }
  return `A route in ${place} in the Naarad catalogue${length}. Its stops and stories have not been published yet.`;
}

const imageUrl = (id) => {
  const path = id ? photoPath(id) : null;
  return path ? absoluteUrl(path) : null;
};

/**
 * The route as a schema.org TouristTrip, its stops as an ordered itinerary of
 * TouristAttractions with their coordinates. schema.org gives a Trip no
 * distance or duration of its own: the distance belongs to the act of
 * travelling it, so it sits on a TravelAction, and the walking time, which
 * has no property to go in, stays on the page.
 */
function trip(route, url) {
  const first = route.stops[0]?.order;
  const stops = route.stops.map((stop) => Seo.compact({
    '@type': 'TouristAttraction',
    '@id': `${url}#stop-${stop.order}`,
    name: stop.name,
    description: stop.summary,
    url: absoluteUrl(routePath(route.slug, stop.order === first ? null : stop.order)),
    image: imageUrl(stop.photo),
    geo: { '@type': 'GeoCoordinates', latitude: stop.lat, longitude: stop.lng },
  }));
  const distance = statedDistance(route);
  return Seo.compact({
    '@type': 'TouristTrip',
    '@id': `${url}#trip`,
    name: route.name,
    description: summary(route),
    url,
    image: imageUrl(route.media?.photo),
    provider: { '@id': Seo.ORG_ID },
    tripOrigin: stops.length ? { '@id': stops[0]['@id'] } : null,
    itinerary: stops.length ? {
      '@type': 'ItemList',
      numberOfItems: stops.length,
      itemListOrder: 'https://schema.org/ItemListOrderAscending',
      itemListElement: stops.map((stop, index) => ({ '@type': 'ListItem', position: index + 1, item: stop })),
    } : null,
    potentialAction: distance ? { '@type': 'TravelAction', distance } : null,
  });
}

export function meta({ route }) {
  const path = routePath(route.slug);
  const place = route.location || route.region || 'India';
  const photo = route.media?.photo || null;
  const facts = [
    statedDistance(route),
    route.stopCount ? `${route.stopCount} stops` : null,
    route.source === 'track' ? 'Recorded track' : null,
  ].filter(Boolean);
  let backdrop = '';
  if (photo) backdrop = ', set on a photograph from the route';
  else if (route.hasGeometry) backdrop = ', with the route line drawn on a plain map';
  const stub = isStub(route);
  return {
    title: `${route.name} · Naarad`,
    description: summary(route),
    path,
    hints: Seo.mapHints(),
    // A stub stays out of search and describes no trip to it (see isStub).
    robots: stub ? 'noindex,follow' : null,
    card: {
      name: `route-${route.slug}`,
      eyebrow: place,
      title: route.name,
      facts,
      photo,
      route: route.hasGeometry ? route.slug : null,
      alt: `${route.name}, ${place}: the Naarad title card${backdrop}.`,
    },
    preload: photo ? { photo, sizes: HERO_SIZES } : null,
    schema: [
      Seo.breadcrumbs([['Routes', sectionPath('routes')], [route.name, path]]),
      ...(stub ? [] : [trip(route, absoluteUrl(path))]),
      Seo.organization(),
    ],
  };
}
