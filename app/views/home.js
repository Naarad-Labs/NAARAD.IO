/* The homepage: a cinematic hero, featured routes with their real previews,
   the creator and language bands, and the magazine strip.

   Desktop reads as an editorial spread; the same components stack into a
   single column on a phone (see home.css). */

import { picture, escapeHtml, getPhoto } from '../media.js';
import { icon } from '../icons.js';
import * as Data from '../data.js';
import { routePreview, terrainSparkline } from '../previews.js';
import { routePath, sectionPath, pilotExploreUrl, PILOT_ORIGIN, PILOT_VISITOR_SIGNIN, PILOT_CREATOR_SIGNIN } from '../urls.js';
import * as Seo from '../seo.js';
import * as I18n from '../i18n.js';

const HERO_SIZES = '(max-width: 1023px) 100vw, 62vw';

const QUICK_LINKS = [
  { icon: 'temple', titleKey: 'nav_explore', title: 'Explore', subKey: 'home_quick_places', sub: 'Places', view: 'explore' },
  { icon: 'headphones', titleKey: 'ctrl_listen', title: 'Listen', subKey: 'nav_stories', sub: 'Stories', view: 'stories' },
  { icon: 'footprints', titleKey: 'flt_walk', title: 'Walk', subKey: 'nav_routes', sub: 'Routes', view: 'routes' },
  { icon: 'users', titleKey: 'home_quick_connect', title: 'Connect', subKey: 'home_quick_people', sub: 'People', view: 'creators' },
];

const LANGUAGES = [
  { label: 'हिंदी', code: 'hi' }, { label: 'தமிழ்', code: 'ta' }, { label: 'తెలుగు', code: 'te' },
  { label: 'ಕನ್ನಡ', code: 'kn' }, { label: 'മലയാളം', code: 'ml' }, { label: 'मराठी', code: 'mr' },
  { label: 'বাংলা', code: 'bn' }, { label: 'ગુજરાતી', code: 'gu' },
];

const EXPERIENCE = [
  { icon: 'book', title: 'Immersive storytelling', copy: 'Places, people, history and culture.' },
  { icon: 'map', title: 'Interactive routes', copy: 'Walk at your own pace.' },
  { icon: 'headphones', title: 'Read aloud', copy: 'Your phone reads each story as you walk.' },
  { icon: 'leaf', title: 'Deeper connections', copy: 'Understand. Appreciate. Preserve.' },
];

function cardDifficulty(value) {
  const clean = String(value || '').toLowerCase();
  if (clean === 'easy') return I18n.t('flt_easy', 'Easy');
  if (clean === 'moderate') return I18n.t('flt_moderate', 'Moderate');
  if (clean === 'hard') return I18n.t('flt_hard', 'Hard');
  return Data.formatDifficulty(value);
}

/** One featured route card: photograph, generated map preview and real facts. */
export function routeCard(route, options = {}) {
  const { compact = false } = options;
  const distance = Data.formatDistance(route.distanceM);
  const duration = Data.formatDuration(route.durationMin);
  const unmeasured = Data.isUnmeasured(route, route.distanceM) && Data.isUnmeasured(route, route.durationMin);
  const terrain = Data.terrainLabel(route);
  const preview = routePreview(route, { width: 150, height: 210, numbered: route.hasStops });
  const spark = terrainSparkline(route);
  const photo = route.media?.card || route.media?.photo;
  const cLang = I18n.contentLangAttr();

  return `<a class="route-card ${compact ? 'is-compact' : ''}" href="${routePath(route.slug)}" data-route="${escapeHtml(route.slug)}">
    <span class="route-card-media">
      ${route.difficulty ? `<span class="route-card-level">${escapeHtml(cardDifficulty(route.difficulty))}</span>` : ''}
      ${photo ? picture(photo, { sizes: '(max-width: 760px) 100vw, 300px', alt: `${route.name}, ${route.location || ''}`, ratio: '4 / 5', className: 'route-card-photo' })
        : '<span class="route-card-photo photo photo-missing"></span>'}
      ${preview ? `<span class="route-card-map">${preview}</span>` : `<span class="route-card-map is-empty"><span>${escapeHtml(I18n.t('flt_no_line', 'No mapped line yet'))}</span></span>`}
    </span>
    <span class="route-card-body">
      <strong class="route-card-title"${cLang}>${escapeHtml(route.name)}</strong>
      <span class="route-card-place"${cLang}>${escapeHtml(route.location || route.region || 'India')}</span>
      <span class="route-card-metrics">
        ${distance ? `<span>${icon('walk')}${escapeHtml(distance)}</span>` : ''}
        ${duration ? `<span>${icon('clock')}${escapeHtml(duration)}</span>` : ''}
        ${unmeasured ? `<span class="is-unmeasured">${icon('walk')}${escapeHtml(I18n.t('disc_not_measured', Data.NOT_MEASURED))}</span>` : ''}
        ${route.stopCount ? `<span>${icon('pin')}${route.stopCount} ${escapeHtml(I18n.t('flt_stops_word', 'stops'))}</span>` : ''}
      </span>
      ${route.themes?.length ? `<span class="chip-list"${cLang}>${route.themes.slice(0, 3).map((theme) => `<span class="chip">${escapeHtml(theme)}</span>`).join('')}</span>` : ''}
      <span class="route-card-terrain">
        ${spark || ''}
        <small${terrain ? cLang : ''}>${escapeHtml(terrain || I18n.t('flt_terrain_unsurveyed', 'Terrain not surveyed'))}</small>
      </span>
      <span class="text-link">${escapeHtml(I18n.t('route_view_route_cap', 'View Route'))} ${icon('arrow')}</span>
    </span>
  </a>`;
}

/** Up to four featured routes' photographs beside the hero photograph, each a link to its route. Empty when none has a photograph. */
function heroMosaic(featured) {
  const tiles = featured.filter((route) => { const id = route.media?.card || route.media?.photo; return id && getPhoto(id); }).slice(0, 4);
  if (!tiles.length) return '';
  return `<nav class="home-mosaic is-${tiles.length}" aria-label="Featured routes">
    ${tiles.map((route) => `<a class="home-mosaic-tile" href="${routePath(route.slug)}" aria-label="${escapeHtml(route.name)}, ${escapeHtml(route.location || route.region || 'India')}">
      ${picture(route.media?.card || route.media?.photo, { sizes: '(max-width: 1023px) 25vw, 180px', alt: '', ratio: '1 / 1' })}
      <span class="home-mosaic-name" aria-hidden="true">${escapeHtml(route.name)}</span>
    </a>`).join('\n    ')}
  </nav>`;
}

function hero(featured) {
  const first = featured[0];
  const mosaic = heroMosaic(featured);
  const cLang = I18n.contentLangAttr();
  return `<section class="home-hero dither-band" data-dither="sand" aria-labelledby="home-title">
    <div class="home-hero-copy">
      <p class="eyebrow"${cLang}>A living heritage, a shared human story</p>
      <h1 id="home-title" class="display"${cLang}>Walk a place. <br><span class="accent">Hear its story.</span></h1>
      <p class="lede"${cLang}>Heritage walks across India, told at the places where the stories happened: real routes, local history, and stories your phone can read aloud as you walk.</p>
      ${I18n.localeNotice()}
      <div class="home-hero-actions">
        <a class="button button-primary home-hero-cta" href="${sectionPath('explore')}" data-view="explore">${escapeHtml(I18n.t('nav_start', 'Start Exploring'))} ${icon('arrow')}</a>
        <a class="button" href="${escapeHtml(pilotExploreUrl())}">${escapeHtml(I18n.t('ctrl_open_app', 'Open visitor app'))} ${icon('arrow')}</a>
        <a class="button" href="${PILOT_VISITOR_SIGNIN}">${escapeHtml(I18n.t('ctrl_visitor_signin', 'Visitor sign-in'))} ${icon('arrow')}</a>
      </div>
      <ul class="quick-links">
        ${QUICK_LINKS.map((link) => `<li><a href="${sectionPath(link.view)}" data-view="${link.view}">
          ${icon(link.icon, { className: 'ico-orange' })}
          <span><b>${escapeHtml(I18n.t(link.titleKey, link.title))}</b><small>${escapeHtml(I18n.t(link.subKey, link.sub))}</small></span>
        </a></li>`).join('')}
      </ul>
    </div>
    <div class="home-hero-media${mosaic ? ' has-mosaic' : ''}">
      <div class="home-hero-main">
      ${picture('hampi-landscape', {
    sizes: HERO_SIZES,
    alt: 'The boulder landscape of Hampi, Karnataka, with temple towers among the rocks',
    priority: true,
    credit: true,
    className: 'home-hero-photo torn-left',
  })}
      <div class="note-card home-hero-note">
        <p class="script">Every stone has a story. <br>All you have to do is listen.</p>
      </div>
      ${first ? `<span class="pin-chip home-hero-place">${icon('pin')}${escapeHtml(first.location || 'India')}</span>` : ''}
      </div>
      ${mosaic}
    </div>
  </section>`;
}

function featuredSection(routes) {
  return `<section class="home-featured" aria-labelledby="featured-title">
    <div class="section-head">
      <div>
        <p class="eyebrow eyebrow-mark">Featured routes</p>
        <h2 id="featured-title" class="section-title">Iconic journeys, deeper stories.</h2>
      </div>
      <div class="section-head-aside">
        <p${I18n.contentLangAttr()}>Curated walking routes with place stories, local context and real route data, at your own pace.</p>
        <a class="button button-sm" href="${sectionPath('routes')}" data-view="routes">${escapeHtml(I18n.t('route_view_all', 'View All Routes'))} ${icon('arrow')}</a>
      </div>
    </div>
    <div class="route-card-grid">${routes.map((route) => routeCard(route)).join('')}</div>
  </section>`;
}

function voicesSection() {
  return `<section class="home-voices" aria-labelledby="voices-title">
    <div class="voices-copy">
      <p class="eyebrow eyebrow-mark">Voices of Naarad</p>
      <h2 id="voices-title" class="section-title">Real people. <br>Richer stories.</h2>
      <p>Naarad is built to carry the voices of the people who know a place best: historians, guides, artists and residents, telling it in their own language.</p>
      <div class="voices-actions">
        <a class="button button-ghost" href="${sectionPath('creators')}" data-view="creators">${escapeHtml(I18n.t('home_meet_creators', 'Meet Our Creators'))} ${icon('arrow')}</a>
        <a class="button button-ghost" href="${PILOT_CREATOR_SIGNIN}">${escapeHtml(I18n.t('home_open_studio', 'Open creator studio'))} ${icon('arrow')}</a>
      </div>
    </div>
    <div class="voices-panel">
      <div class="voices-open">
        <p class="eyebrow">Creator programme</p>
        <h3>Recording opens city by city.</h3>
        <p class="voices-note">No creator narration has been published yet. The first recordings will appear here as creators in each city finish them, credited by name.</p>
        <a class="text-link" href="${sectionPath('creators')}" data-view="creators">${escapeHtml(I18n.t('home_apply_city', 'Apply to narrate your city'))} ${icon('arrow')}</a>
      </div>
      <div class="voices-open">
        <p class="eyebrow">${escapeHtml(I18n.t('venue_eyebrow', 'Venue partners'))}</p>
        <h3>Museums and exhibitions.</h3>
        <p class="voices-note">Link a QR sign to a published route today; visitors browse it as guests. Venue accounts and analytics are planned.</p>
        <div class="voices-links">
          <a class="text-link" href="${PILOT_ORIGIN}/venue/">${escapeHtml(I18n.t('ctrl_venue_portal', 'Open venue partner portal'))} ${icon('arrow')}</a>
          <a class="text-link" href="${sectionPath('venues')}" data-view="venues">${escapeHtml(I18n.t('ctrl_venue_guide', 'Venue partner guide'))} ${icon('arrow')}</a>
        </div>
      </div>
      <ul class="voices-roles">
        <li>${icon('mic')}<span><b>Historians &amp; guides</b><small>Context that holds up</small></span></li>
        <li>${icon('temple')}<span><b>Temple and site staff</b><small>What a visitor never sees</small></span></li>
        <li>${icon('users')}<span><b>Residents</b><small>The place as it is lived</small></span></li>
      </ul>
    </div>
    <div class="voices-languages">
      <p class="eyebrow eyebrow-mark">Multilingual audio</p>
      <h2>India's stories, <br>in your language.</h2>
      <p>Naarad is built for stories in the languages people actually use, not only in English. Every story published so far is in English.</p>
      <ul class="language-list">
        ${LANGUAGES.map((language) => `<li lang="${language.code}">${language.label}</li>`).join('')}
        <li class="is-more">+ more</li>
      </ul>
      <p class="note-plain">Different languages. <br>The same wonder.</p>
    </div>
  </section>`;
}

function experienceSection(routes) {
  const strip = routes.filter((route) => route.media?.photo).slice(0, 4);
  return `<section class="home-experience" aria-labelledby="experience-title">
    <div class="experience-copy">
      <p class="eyebrow eyebrow-mark">The Naarad experience</p>
      <h2 id="experience-title" class="section-title">Like a magazine. <br>Made for real places.</h2>
      <p>Stories, photography and interactive routes in one piece, so reading about a place and walking it are the same experience.</p>
      <a class="button button-sm" href="${routePath('hampi-heritage-trail')}" data-route="hampi-heritage-trail">${escapeHtml(I18n.t('home_look_inside', 'Take a Look Inside'))} ${icon('arrow')}</a>
    </div>
    <div class="experience-strip">
      ${strip.map((route, index) => `<article class="magazine-page" style="--index:${index}">
        ${picture(route.media.photo, { sizes: '230px', alt: '', ratio: '3 / 4' })}
        <div class="magazine-page-copy">
          <span class="magazine-index">0${index + 1}</span>
          <h3>${escapeHtml(route.name)}</h3>
          <p>${escapeHtml((route.lede || route.overview || '').slice(0, 92))}${(route.lede || '').length > 92 ? '…' : ''}</p>
        </div>
      </article>`).join('')}
    </div>
    <ul class="experience-points">
      ${EXPERIENCE.map((point) => `<li>${icon(point.icon, { className: 'ico-orange' })}<span><b>${point.title}</b><small>${point.copy}</small></span></li>`).join('')}
    </ul>
  </section>`;
}

/** The intro video, or '' when content/visuals.json lists none. No autoplay: it has sound. */
export function introVideoMarkup(visuals) {
  const video = visuals?.introVideo;
  if (!video?.src || !video.captions) return '';   // a narrated video without captions fails WCAG 1.2.2
  return `<section class="home-video" aria-labelledby="intro-video-title">
    <h2 id="intro-video-title" class="section-title">See Naarad in two minutes.</h2>
    <video controls playsinline preload="metadata" src="${escapeHtml(video.src)}"${video.poster ? ` poster="${escapeHtml(video.poster)}"` : ''}>
      <track kind="captions" src="${escapeHtml(video.captions)}" srclang="en" label="English" default>
    </video>
  </section>`;
}

/** The route-tracker picture (an Ultramock export), or '' when content/visuals.json lists none. */
export function trackerSectionMarkup(visuals) {
  const tracker = visuals?.tracker;
  if (!tracker?.image) return '';
  return `<section class="home-how" aria-labelledby="how-title">
    <h2 id="how-title" class="section-title">Your walk, tracked as you go.</h2>
    <img src="${escapeHtml(tracker.image)}" width="${Number(tracker.width) || 1200}" height="${Number(tracker.height) || 800}" alt="${escapeHtml(tracker.alt || '')}" loading="lazy" decoding="async">
  </section>`;
}

async function loadVisuals() {
  try {
    const response = await fetch('/content/visuals.json');
    return response.ok ? await response.json() : {};
  } catch {
    return {};
  }
}

export async function render() {
  const [featured, all, visuals] = await Promise.all([Data.featuredRoutes(4), Data.loadRoutes(), loadVisuals()]);
  const editorial = all.filter((route) => route.source === 'editorial');
  return `<div class="home">
    ${hero(featured)}
    ${introVideoMarkup(visuals)}
    ${featuredSection(featured)}
    ${trackerSectionMarkup(visuals)}
    ${voicesSection()}
    ${experienceSection(editorial.length ? editorial : featured)}
  </div>`;
}

export const stylesheet = '/app/home.css';

export function meta() {
  return {
    title: 'Naarad · Walk a place. Hear its story.',
    description: Seo.SITE_DESCRIPTION,
    path: '/',
    card: Seo.HOME_CARD,
    preload: { photo: Seo.HOME_CARD.photo, sizes: HERO_SIZES },
    schema: [Seo.website(), Seo.organization()],
  };
}
