/* About, the not-found page, and anything else that is a page of prose,
   usually with a picture. */

import { picture, escapeHtml } from '../media.js';
import { icon } from '../icons.js';
import { sectionPath, routePath, PILOT_VISITOR_SIGNIN, PILOT_CREATOR_SIGNIN, PILOT_VENUE_PORTAL } from '../urls.js';
import * as Seo from '../seo.js';
import * as I18n from '../i18n.js';
import { loadPrefs, savePrefs, clearPrefs } from '../filter-prefs.js';

export const VENUE_CHECKLIST_KEY = 'naarad.venue-checklist.v1';

const VENUE_CHECKLIST = [
  { id: 'portal', key: 'venue_check_step_portal', fallback: 'Sign in at the venue partner portal and verify anonymous walk count export.', linkLabelKey: 'ctrl_venue_portal', linkFallback: 'Open venue partner portal', href: PILOT_VENUE_PORTAL },
  { id: 'route', key: 'venue_check_step_route', fallback: 'Choose the public route URL (or specific stop link) for your entrance sign.', linkLabelKey: 'ctrl_browse_all', linkFallback: 'Browse all routes', view: 'routes' },
  { id: 'status', key: 'venue_check_step_status', fallback: 'Check whether the route is a published walk with stops or a preview listing.', linkLabelKey: 'disc_finder_eyebrow', linkFallback: 'Itinerary finder', href: '/explore/#itinerary-finder', view: 'explore' },
  { id: 'qr', key: 'venue_check_step_qr', fallback: 'Test scanning the QR link on iOS and Android without signing in.', linkLabelKey: 'ctrl_view_route', linkFallback: 'View route', href: routePath('hampi-heritage-trail') },
  { id: 'signal', key: 'venue_check_step_signal', fallback: 'Place QR signs where signal is reliable and note that map tiles need live data.' },
];

const HERO_SIZES = '(max-width: 1023px) 100vw, 46vw';

const PAGES = {
  about: {
    eyebrowKey: 'info_about_eyebrow',
    eyebrow: 'About Naarad',
    title: 'Explore. Listen. <br><span class="accent">Connect.</span>',
    lede: 'Naarad is a heritage atlas for India: walking routes with the stories of the places they pass, told at the places themselves.',
    photo: 'hampi-chariot-wheel',
    actions: [{ labelKey: 'info_explore_routes', label: 'Explore routes', view: 'routes' }],
    sections: [
      {
        heading: 'What it is',
        body: 'Every route on Naarad carries its real facts: how far it goes, how long it takes, where its stops are and what the ground does between them. Where a route has stops, each one has a story written for it, and you can read or listen to it as you walk.',
      },
      {
        heading: 'Where the data comes from',
        body: 'Route lines through published stops are drawn between their real coordinates and labelled as connecting lines, not surveyed tracks. Elevation profiles are sampled from NASA SRTM 30 m data. Photographs are freely licensed, and every one carries its photographer and licence.',
      },
      {
        heading: 'What is still being built',
        body: 'Creator narration, machine transcription and translation, offline route bundles and accounts need the Naarad backend. Those parts of the interface say so where you meet them, instead of showing something that is not there.',
      },
    ],
  },
  venues: {
    eyebrowKey: 'venue_eyebrow',
    eyebrow: 'Venue partners',
    title: 'Guides for museums, <br><span class="accent">sites and exhibitions.</span>',
    lede: 'Connect visitors at your entrance straight to a published Naarad walking route, and sign in to the venue partner portal to view and export anonymous walk counts for your venue.',
    photo: 'hampi-gopuram',
    actions: [
      { labelKey: 'ctrl_venue_portal', label: 'Open venue partner portal', href: PILOT_VENUE_PORTAL, primary: true },
      { labelKey: 'ctrl_browse_all', label: 'Browse all routes', view: 'routes' },
    ],
    sections: [
      {
        headingKey: 'venue_workflow',
        heading: 'Partner workflow',
        body: 'Everything a venue team needs is ready in three practical steps, without forcing visitors to download a separate app.',
        points: [
          'Sign in at the venue partner portal to check and export anonymous walk counts for your venue.',
          'Print a QR code pointing to your route page on naarad.io at the ticket counter, foyer or first gallery.',
          'Let visitors open, read and listen as guests immediately; signing in is optional and separate from browsing.',
        ],
      },
      {
        headingKey: 'venue_qr',
        heading: 'QR scan-to-tour instructions',
        body: 'Link entrance signage directly to the public route address (such as /routes/hampi-heritage-trail/) or to a specific stop (?stop=2).',
        points: [
          'Visitors scan with their phone camera and open the walk in their mobile browser with no login gate.',
          'Place QR signs where mobile signal is reliable so the route page and written stop stories load cleanly at the start.',
          'Test the printed link on both iOS and Android cameras before putting signage on display.',
        ],
      },
      {
        headingKey: 'venue_offline',
        heading: 'On-site and offline visitor guidance',
        body: 'Share accurate expectations on signage so visitors know what works when reception drops indoors.',
        points: [
          'Once a visitor opens a route online, the page and cached stop text stay readable if signal drops, and device read-aloud works from that written text.',
          'Interactive map tiles require a live data connection; downloadable offline map packs and recorded audio bundles are not part of this release.',
          'Remind visitors to bring headphones for quiet galleries and keep the browser tab open as they walk.',
        ],
      },
    ],
    checklist: true,
    roles: [
      {
        eyebrowKey: 'venue_eyebrow',
        eyebrow: 'Venue partners',
        heading: 'Museums, sites and exhibitions',
        copy: 'View and export anonymous walk counts for your own venue.',
        primary: { labelKey: 'ctrl_venue_portal_short', label: 'Venue partner portal', href: PILOT_VENUE_PORTAL, primary: true },
      },
      {
        eyebrowKey: 'venue_role_creators',
        eyebrow: 'Creators and narrators',
        heading: 'Historians, guides and residents',
        copy: 'Draft stop stories locally in the browser or sign in to Creator Studio to submit drafts for review.',
        primary: { labelKey: 'ctrl_creator_signin', label: 'Creator Studio sign-in', href: PILOT_CREATOR_SIGNIN },
        secondary: { labelKey: 'ctrl_draft_space', label: 'Open drafting space', view: 'creators' },
      },
      {
        eyebrowKey: 'venue_role_visitors',
        eyebrow: 'Visitors and guests',
        heading: 'Walkers and museum guests',
        copy: 'Browse published routes free with no account, or sign in on the visitor app to sync your journey.',
        primary: { labelKey: 'ctrl_guest_explore', label: 'Explore free as guest', view: 'explore' },
        secondary: { labelKey: 'ctrl_visitor_signin', label: 'Visitor sign-in', href: PILOT_VISITOR_SIGNIN },
      },
    ],
  },
  // What 404.html shows for an address that has no page.
  'not-found': {
    eyebrowKey: 'info_not_found_eyebrow',
    eyebrow: 'Page not found',
    title: 'This page is not <br><span class="accent">on the map.</span>',
    lede: 'The address may be mistyped, or the page may have moved. Every route and story on Naarad is listed on the pages below.',
    photo: null,
    actions: [
      { labelKey: 'journey_browse_routes', label: 'Browse routes', view: 'routes' },
      { labelKey: 'info_read_stories', label: 'Read the stories', view: 'stories' },
      { labelKey: 'venue_eyebrow', label: 'Venue partners', view: 'venues' },
    ],
    sections: [],
  },
};

function actionLink(action, primaryDefault = false) {
  const href = action.href || sectionPath(action.view);
  const viewAttr = action.view ? ` data-view="${action.view}"` : '';
  const isPrimary = action.primary ?? primaryDefault;
  const label = action.labelKey ? I18n.t(action.labelKey, action.label) : action.label;
  return `<a class="button${isPrimary ? ' button-primary' : ''}${action.small ? ' button-sm' : ''}" href="${escapeHtml(href)}"${viewAttr}>${escapeHtml(label)} ${icon('arrow')}</a>`;
}

export function readChecklist() {
  const saved = loadPrefs(VENUE_CHECKLIST_KEY) || {};
  const state = {};
  for (const step of VENUE_CHECKLIST) state[step.id] = Boolean(saved[step.id]);
  return state;
}

export function toggleChecklistStep(id, checked) {
  if (!VENUE_CHECKLIST.some((step) => step.id === id)) return readChecklist();
  const next = readChecklist();
  next[id] = Boolean(checked);
  const hasAny = Object.values(next).some(Boolean);
  if (hasAny) savePrefs(VENUE_CHECKLIST_KEY, next);
  else clearPrefs(VENUE_CHECKLIST_KEY);
  return next;
}

export function resetChecklist() {
  clearPrefs(VENUE_CHECKLIST_KEY);
  return readChecklist();
}

export function checklistProgressText(state = readChecklist()) {
  const done = Object.values(state).filter(Boolean).length;
  return `${done} / ${VENUE_CHECKLIST.length} ${I18n.t('venue_check_progress', 'steps checked on this device')}`;
}

function renderChecklist() {
  const state = readChecklist();
  const done = Object.values(state).filter(Boolean).length;
  return `<section class="info-checklist" id="venue-checklist" aria-labelledby="venue-checklist-title">
    <div class="info-roles-head">
      <p class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('venue_check_eyebrow', 'Venue onboarding checklist'))}</p>
      <h2 id="venue-checklist-title" class="section-title">${escapeHtml(I18n.t('venue_check_title', 'Ready your signage and portal access.'))}</h2>
      <p class="data-note">${escapeHtml(I18n.t('venue_check_intro', 'Track setup steps locally in this browser. Nothing is submitted and no contact details are collected.'))}</p>
    </div>
    <ol class="checklist-list">
      ${VENUE_CHECKLIST.map((step, index) => `<li class="checklist-row">
        <label class="checklist-item">
          <input type="checkbox" data-venue-check="${escapeHtml(step.id)}"${state[step.id] ? ' checked' : ''}>
          <span><b>${index + 1}.</b> ${escapeHtml(I18n.t(step.key, step.fallback))}</span>
        </label>
        ${step.href || step.view ? `<a class="text-link" href="${escapeHtml(step.href || sectionPath(step.view))}"${step.view ? ` data-view="${step.view}"` : ''}>${escapeHtml(I18n.t(step.linkLabelKey, step.linkFallback))} ${icon('arrow')}</a>` : ''}
      </li>`).join('')}
    </ol>
    <div class="checklist-foot">
      <p class="data-note"><span id="venue-checklist-progress" role="status">${escapeHtml(checklistProgressText(state))}</span></p>
      <button type="button" class="text-link" data-venue-check-reset${done ? '' : ' hidden'}>${escapeHtml(I18n.t('venue_check_reset', 'Reset checklist'))}</button>
    </div>
  </section>`;
}

export async function render(context) {
  const page = PAGES[context.view] || PAGES.about;
  const cLang = I18n.contentLangAttr();
  const eyebrow = page.eyebrowKey ? I18n.t(page.eyebrowKey, page.eyebrow) : page.eyebrow;
  return `<div class="info-page">
    <header class="info-hero dither-band${page.photo ? '' : ' is-plain'}" data-dither="sand">
      <div class="info-hero-copy">
        <p class="eyebrow eyebrow-mark">${escapeHtml(eyebrow)}</p>
        <h1 class="display"${cLang}>${page.title}</h1>
        <p class="lede"${cLang}>${escapeHtml(page.lede)}</p>
        ${I18n.localeNotice()}
        <div class="info-actions">
          ${page.actions.map((action, index) => actionLink(action, index === 0)).join('')}
        </div>
      </div>
      ${page.photo ? `<div class="info-hero-media">
        ${picture(page.photo, { sizes: HERO_SIZES, alt: '', priority: true, credit: true, className: 'torn-left' })}
      </div>` : ''}
    </header>
    ${page.sections.length ? `<div class="info-body">
      ${page.sections.map((section) => `<section>
        <h2 class="eyebrow eyebrow-mark">${escapeHtml(section.headingKey ? I18n.t(section.headingKey, section.heading) : section.heading)}</h2>
        <p${cLang}>${escapeHtml(section.body)}</p>
        ${section.points?.length ? `<ol class="info-list"${cLang}>${section.points.map((point) => `<li>${escapeHtml(point)}</li>`).join('')}</ol>` : ''}
      </section>`).join('')}
    </div>` : ''}
    ${page.checklist ? renderChecklist() : ''}
    ${page.roles?.length ? `<section class="info-roles" aria-labelledby="info-roles-title">
      <div class="info-roles-head">
        <p class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('venue_roles_eyebrow', 'Choose the right entry'))}</p>
        <h2 id="info-roles-title" class="section-title">${escapeHtml(I18n.t('venue_roles_title', 'Separate entry points by role.'))}</h2>
      </div>
      <div class="info-role-grid">
        ${page.roles.map((role) => `<article class="info-role-card">
          <p class="eyebrow">${escapeHtml(role.eyebrowKey ? I18n.t(role.eyebrowKey, role.eyebrow) : role.eyebrow)}</p>
          <h3${cLang}>${escapeHtml(role.heading)}</h3>
          <p${cLang}>${escapeHtml(role.copy)}</p>
          <div class="info-role-actions">
            ${actionLink({ ...role.primary, small: true }, false)}
            ${role.secondary ? `<a class="text-link" href="${escapeHtml(role.secondary.href || sectionPath(role.secondary.view))}"${role.secondary.view ? ` data-view="${role.secondary.view}"` : ''}>${escapeHtml(role.secondary.labelKey ? I18n.t(role.secondary.labelKey, role.secondary.label) : role.secondary.label)} ${icon('arrow')}</a>` : ''}
          </div>
        </article>`).join('')}
      </div>
    </section>` : ''}
  </div>`;
}

export const stylesheet = '/app/info.css';

export function meta({ view } = {}) {
  if (view === 'not-found') {
    // No canonical: this is not a page, and it must never be indexed as one.
    return {
      title: 'Page not found · Naarad',
      description: 'There is no page at this address on Naarad.',
      path: null,
      robots: 'noindex',
    };
  }
  if (view === 'venues') {
    return {
      title: 'Venues · Naarad',
      description: 'Venue partner guide for museums, heritage sites and exhibitions on Naarad: partner portal sign-in, QR visitor instructions and on-site tips.',
      path: sectionPath('venues'),
      card: Seo.HOME_CARD,
      preload: { photo: PAGES.venues.photo, sizes: HERO_SIZES },
      schema: [Seo.breadcrumbs([['Venues', sectionPath('venues')]]), Seo.organization()],
    };
  }
  return {
    title: 'About · Naarad',
    description: 'What Naarad is, where its route and elevation data comes from, and what is still being built.',
    path: sectionPath('about'),
    card: Seo.HOME_CARD,
    preload: { photo: PAGES.about.photo, sizes: HERO_SIZES },
    schema: [Seo.breadcrumbs([['About', sectionPath('about')]])],
  };
}
