import { picture, escapeHtml } from '../media.js';
import { icon } from '../icons.js';
import * as Data from '../data.js';
import {
  PILOT_ORIGIN, sectionPath, routePath, absoluteUrl, pilotRouteUrl, routeStatus, isValidSlug,
  PILOT_VISITOR_SIGNIN, PILOT_CREATOR_SIGNIN, PILOT_VENUE_PORTAL,
} from '../urls.js';
import { copyLink, shareLink } from '../share.js';
import * as Seo from '../seo.js';
import * as I18n from '../i18n.js';
import { loadPrefs, savePrefs, clearPrefs } from '../filter-prefs.js';

export const VENUE_CHECKLIST_KEY = 'naarad.venue-checklist.v1';

const VENUE_CHECKLIST = [
  { id: 'portal', key: 'venue_check_step_portal', fallback: 'See the venue partner portal preview on app.naarad.io (prospective only: no venue accounts or dashboard are available yet).', linkLabelKey: 'ctrl_venue_portal', linkFallback: 'Open venue partner portal (preview)', href: PILOT_VENUE_PORTAL },
  { id: 'route', key: 'venue_check_step_route', fallback: 'Choose the public route URL (or specific stop link) for your entrance sign.', linkLabelKey: 'ctrl_browse_all', linkFallback: 'Browse all routes', view: 'routes' },
  { id: 'status', key: 'venue_check_step_status', fallback: 'Check whether the route is a published walk with stops or a preview listing.', linkLabelKey: 'disc_finder_eyebrow', linkFallback: 'Itinerary finder', href: '/explore/#itinerary-finder', view: 'explore' },
  { id: 'qr', key: 'venue_check_step_qr', fallback: 'Test scanning the QR link on iOS and Android without signing in.', linkLabelKey: 'ctrl_view_route', linkFallback: 'View route', href: routePath('hampi-heritage-trail') },
  { id: 'signal', key: 'venue_check_step_signal', fallback: 'Place QR signs where signal is reliable and note that map tiles need live data.' },
];

const HERO_SIZES = '(max-width: 1023px) 100vw, 46vw';
const isPrerender = () => Boolean(globalThis.__NAARAD_PRERENDER__);

let cachedRoutes = [];
let chooserState = { slug: null, stop: null };
let eventsBound = false;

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
    lede: 'Connect visitors at your entrance straight to a published Naarad walking route on naarad.io, and see a preview of a prospective venue portal on app.naarad.io. No venue dashboard is available yet.',
    photo: 'hampi-gopuram',
    actions: [
      { labelKey: 'ctrl_venue_portal', label: 'Open venue partner portal (preview)', href: PILOT_VENUE_PORTAL, primary: true },
      { labelKey: 'ctrl_browse_all', label: 'Browse all routes', view: 'routes' },
    ],
    sections: [
      {
        headingKey: 'venue_workflow',
        heading: 'Partner workflow',
        body: 'Prepare verified public entrance links right here for published walks, without a venue account. The venue portal is a separate, prospective preview.',
        points: [
          'Pick a published walk or individual stop in the entrance-link chooser below and copy the public URL for your print QR tool.',
          'Let visitors open, read, and use device read-aloud as guests immediately in their browser with no login gate and no tracking on this site.',
          'Treat the venue portal on app.naarad.io as a preview only: no venue accounts or dashboard are provisioned, and this public site does not collect or report visitor analytics.',
        ],
      },
      {
        headingKey: 'venue_qr',
        heading: 'QR scan-to-tour instructions',
        body: 'Link entrance signage directly to a published public route address (such as /routes/hampi-heritage-trail/) or to a specific stop (?stop=2).',
        points: [
          'Paste the copied link into your venue team’s own print QR tool; this page calls no external QR API.',
          'Visitors scan with their phone camera and open the walk in their mobile browser with no login gate.',
          'Place QR signs where mobile signal is reliable and test the link on both iOS and Android before display.',
        ],
      },
      {
        headingKey: 'venue_offline',
        heading: 'On-site and offline visitor guidance',
        body: 'Share accurate expectations on signage so visitors know what works indoors and what is still prospective.',
        points: [
          'Once a visitor opens a published route online, the cached page and written English stop stories stay readable offline and work with device read-aloud.',
          'Interactive map tiles require a live data connection; downloadable offline map packs, recorded creator audio, and non-English story editions are not yet published.',
          'Step-free and wheelchair accessibility have not been surveyed across routes; remind visitors to check local site access and bring headphones for quiet galleries.',
        ],
      },
    ],
    chooser: true,
    checklist: true,
    roles: [
      {
        eyebrowKey: 'venue_eyebrow',
        eyebrow: 'Venue partners',
        heading: 'Museums, sites and exhibitions',
        copy: 'Prospective venue portal preview on app.naarad.io. No venue accounts or dashboard are available yet, and no visitor analytics are collected on this site.',
        primary: { labelKey: 'ctrl_venue_portal_short', label: 'Venue partner portal (preview)', href: PILOT_VENUE_PORTAL, primary: true },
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
        copy: 'Browse published routes free with no account, or sign in on the visitor app for contributions and account controls. Walk recaps stay on your device.',
        primary: { labelKey: 'ctrl_guest_explore', label: 'Explore free as guest', view: 'explore' },
        secondary: { labelKey: 'ctrl_visitor_signin', label: 'Visitor sign-in', href: PILOT_VISITOR_SIGNIN },
      },
    ],
  },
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

async function loadVenueRoutes() {
  try {
    cachedRoutes = await Data.loadRoutes();
  } catch {
    cachedRoutes = [];
  }
  return cachedRoutes;
}

export function entranceLinkModel(routes = [], { slug = null, stop = null } = {}) {
  const list = Array.isArray(routes) ? routes : [];
  const published = list.filter((item) => routeStatus(item) === 'published' && item.stops?.length);
  const preview = list.filter((item) => !(routeStatus(item) === 'published' && item.stops?.length));
  const route = (slug ? list.find((item) => item.slug === slug) : null) || published[0] || list[0] || null;
  const isPublished = Boolean(route && routeStatus(route) === 'published' && route.stops?.length);
  const stops = isPublished ? route.stops : [];
  const firstStopOrder = stops[0]?.order ?? 1;
  const requested = stop != null && stop !== '' ? Number(stop) : null;
  const selectedStop = isPublished && Number.isInteger(requested)
    ? (stops.find((item) => item.order === requested) || null)
    : null;
  const queryStop = selectedStop && selectedStop.order !== firstStopOrder ? selectedStop.order : null;
  const valid = Boolean(route && isValidSlug(route.slug));
  const publicPath = valid ? routePath(route.slug, queryStop) : null;
  const publicUrl = publicPath ? absoluteUrl(publicPath) : null;
  const appUrl = valid ? pilotRouteUrl(route, { stop: queryStop }) : null;
  const canSignage = Boolean(isPublished && publicPath && publicUrl && appUrl);
  const publishedLangs = route ? Data.publishedLanguages(route) : [];
  const plannedLangs = route ? Data.plannedLanguages(route) : [];
  return {
    routes: list,
    published,
    preview,
    route,
    isPublished,
    stops,
    selectedStop,
    stopOrder: selectedStop ? selectedStop.order : null,
    publicPath,
    publicUrl,
    appUrl,
    canSignage,
    publishedLangs,
    plannedLangs,
  };
}

function renderStopOptions(model) {
  if (!model.canSignage) {
    return `<option value="">${escapeHtml(I18n.t('disc_stops_unpub', 'Stops not published'))}</option>`;
  }
  const stopWord = I18n.t('venue_chooser_stop_prefix', 'Stop');
  return [
    `<option value=""${model.stopOrder == null ? ' selected' : ''}>${escapeHtml(I18n.t('venue_chooser_whole_route', 'Whole route (opens at stop 1)'))}</option>`,
    ...model.stops.map((stop) => `<option value="${stop.order}"${model.stopOrder === stop.order ? ' selected' : ''}>${escapeHtml(stopWord)} ${stop.order}: ${escapeHtml(stop.name)}</option>`),
  ].join('');
}

function chooserLanguageText(model) {
  const pub = model.publishedLangs.map((code) => I18n.languageName(code));
  const plan = model.plannedLangs.map((code) => I18n.languageName(code));
  if (pub.length) {
    const base = `${pub.join(', ')} (${I18n.t('lang_published', 'published')})`;
    return plan.length ? `${base} · ${I18n.t('lang_planned_label', 'Planned')}: ${plan.join(', ')}` : base;
  }
  return I18n.t('lang_none_published', 'No story language published yet');
}

function renderChooserOutput(model) {
  const cLang = I18n.contentLangAttr();
  if (!model.route) {
    return `<div class="empty-state">${icon('pin')}<div><strong>${escapeHtml(I18n.t('venue_chooser_empty', 'No catalogue routes are loaded right now.'))}</strong></div></div>`;
  }
  const { route } = model;
  const statusLabel = model.isPublished
    ? I18n.t('disc_published', 'Published walk')
    : I18n.t('disc_preview', 'Preview listing');
  const duration = Data.formatDuration(route.durationMin) || I18n.t('disc_not_measured', Data.NOT_MEASURED);
  const distance = Data.formatDistance(route.distanceM) || I18n.t('disc_not_measured', Data.NOT_MEASURED);
  const stopsText = model.isPublished
    ? `${route.stopCount} ${I18n.t('flt_stops_word', 'stops')}`
    : I18n.t('disc_stops_unpub', 'Stops not published');
  const disabledAttr = model.canSignage ? '' : ' disabled aria-disabled="true"';
  const shareTitle = model.selectedStop ? `${route.name} · ${model.selectedStop.name}` : route.name;

  return `<div class="chooser-meta">
      <span class="chip ${model.isPublished ? 'is-published' : 'is-preview'}">${escapeHtml(statusLabel)}</span>
      <div class="chooser-meta-facts">
        <span${cLang}>${icon('pin')}${escapeHtml(route.location || route.region || 'India')}</span>
        <span>${icon('flag')}${escapeHtml(stopsText)}</span>
        <span>${icon('clock')}${escapeHtml(duration)}</span>
        <span>${icon('walk')}${escapeHtml(distance)}</span>
        <span>${icon('globe')}${escapeHtml(chooserLanguageText(model))}</span>
      </div>
    </div>
    ${model.canSignage ? '' : `<div class="empty-state chooser-disabled-notice" role="status">${icon('sparkle')}<div>
      <strong>${escapeHtml(I18n.t('venue_chooser_disabled_title', 'Not ready for entrance signage'))}</strong>
      <p>${escapeHtml(I18n.t('venue_chooser_disabled_body', 'Stops and stories are not published for this route yet. Stop selection and signage link actions stay disabled until stops are published; choose a published walk above for signage.'))}</p>
    </div></div>`}
    <div class="chooser-links">
      <div class="chooser-link-card${model.canSignage ? '' : ' is-disabled'}">
        <span class="chooser-link-label">${escapeHtml(I18n.t('venue_chooser_public_label', 'Public entrance URL (live on naarad.io)'))}</span>
        <code class="chooser-url" data-venue-public-url>${escapeHtml(model.canSignage ? model.publicUrl : (model.publicUrl || '—'))}</code>
        <div class="chooser-actions">
          <button type="button" class="button button-primary button-sm" data-action="copy-link" data-share-url="${escapeHtml(model.canSignage ? model.publicPath : '')}"${disabledAttr}>${icon('link')} <span>${escapeHtml(I18n.t('venue_chooser_copy_public', 'Copy public link'))}</span></button>
          <button type="button" class="button button-sm" data-action="share" data-share-url="${escapeHtml(model.canSignage ? model.publicPath : '')}"${disabledAttr}>${icon('share')} <span>${escapeHtml(I18n.t('venue_chooser_share_public', 'Share public link'))}</span></button>
          ${model.publicPath ? `<a class="text-link" href="${escapeHtml(model.publicPath)}" data-route="${escapeHtml(route.slug)}">${escapeHtml(model.canSignage ? I18n.t('venue_chooser_open_public', 'Open public page') : I18n.t('venue_chooser_open_preview', 'Inspect preview page'))} ${icon('arrow')}</a>` : ''}
        </div>
      </div>
      <div class="chooser-link-card${model.canSignage ? '' : ' is-disabled'}">
        <span class="chooser-link-label">${escapeHtml(I18n.t('venue_chooser_app_label', 'Visitor-app link preview (pilot handoff on app.naarad.io)'))}</span>
        <code class="chooser-url" data-venue-app-url>${escapeHtml(model.canSignage ? model.appUrl : (model.appUrl || '—'))}</code>
        <div class="chooser-actions">
          <button type="button" class="button button-sm" data-venue-app-copy="${escapeHtml(model.canSignage ? model.appUrl : '')}"${disabledAttr}>${icon('link')} <span>${escapeHtml(I18n.t('venue_chooser_copy_app', 'Copy visitor-app link'))}</span></button>
          <button type="button" class="button button-sm" data-venue-app-share="${escapeHtml(model.canSignage ? model.appUrl : '')}" data-venue-app-title="${escapeHtml(shareTitle)}"${disabledAttr}>${icon('share')} <span>${escapeHtml(I18n.t('venue_chooser_share_app', 'Share visitor-app link'))}</span></button>
          ${model.canSignage ? `<a class="text-link" href="${escapeHtml(model.appUrl)}">${escapeHtml(I18n.t('ctrl_open_route_app', 'Open route in visitor app'))} ${icon('arrow')}</a>` : ''}
        </div>
      </div>
    </div>
    <p class="data-note chooser-feedback" data-venue-chooser-feedback aria-live="polite"></p>`;
}

function renderEntranceChooser(routes, selection = {}) {
  const model = entranceLinkModel(routes, selection);
  const cLang = I18n.contentLangAttr();
  const routeOption = (route) => {
    const place = route.location || route.region || '';
    const suffix = route.hasStops
      ? `${route.stopCount} ${I18n.t('flt_stops_word', 'stops')}`
      : I18n.t('disc_preview', 'Preview listing');
    return `<option value="${escapeHtml(route.slug)}"${model.route?.slug === route.slug ? ' selected' : ''}>${escapeHtml(route.name)}${place ? ` — ${escapeHtml(place)}` : ''} (${escapeHtml(suffix)})</option>`;
  };
  return `<section class="info-chooser" id="venue-entrance-chooser" aria-labelledby="venue-chooser-title">
    <div class="info-roles-head">
      <p class="eyebrow eyebrow-mark">${escapeHtml(I18n.t('venue_chooser_eyebrow', 'Entrance-link chooser'))}</p>
      <h2 id="venue-chooser-title" class="section-title">${escapeHtml(I18n.t('venue_chooser_title', 'Build a verified public signage link.'))}</h2>
      <p class="data-note">${escapeHtml(I18n.t('venue_chooser_intro', 'Choose a published walk or a specific stop from the catalogue, preview the exact public and visitor-app URLs, and copy or share locally. No QR API, visitor tracking, or account is used.'))}</p>
    </div>
    <form class="chooser-controls" data-venue-chooser-form>
      <label class="field">
        <span>${escapeHtml(I18n.t('venue_chooser_route', 'Catalogue route'))}</span>
        <select id="venue-entrance-route" data-venue-chooser="route"${model.routes.length ? '' : ' disabled'}>
          ${model.published.length ? `<optgroup label="${escapeHtml(I18n.t('venue_chooser_group_pub', 'Published walks (ready for signage)'))}">${model.published.map(routeOption).join('')}</optgroup>` : ''}
          ${model.preview.length ? `<optgroup label="${escapeHtml(I18n.t('venue_chooser_group_prev', 'Preview listings (stops not published)'))}">${model.preview.map(routeOption).join('')}</optgroup>` : ''}
        </select>
      </label>
      <label class="field">
        <span>${escapeHtml(I18n.t('venue_chooser_stop', 'Entrance target'))}</span>
        <select id="venue-entrance-stop" data-venue-chooser="stop"${model.canSignage ? '' : ' disabled'}>
          ${renderStopOptions(model)}
        </select>
      </label>
    </form>
    <div class="chooser-output" data-venue-chooser-output>${renderChooserOutput(model)}</div>
    <ul class="chooser-scope">
      <li><b>${escapeHtml(I18n.t('venue_chooser_live_label', 'Live now on naarad.io:'))}</b> <span${cLang}>public route and stop URLs for published walks, written English stop stories, browser read-aloud, local offline page caching, and local link copy/share without tracking or QR APIs.</span></li>
      <li><b>${escapeHtml(I18n.t('venue_chooser_pilot_label', 'Prospective pilot (separate on app.naarad.io):'))}</b> <span${cLang}>a venue portal preview (no venue accounts or dashboard yet), recorded creator narration, planned non-English stories, and future accessibility surveys (step-free accessibility is not surveyed and no visitor analytics are collected on this site).</span></li>
    </ul>
  </section>`;
}

function paintChooser(updateStops = false) {
  if (typeof document === 'undefined') return;
  const output = document.querySelector('[data-venue-chooser-output]');
  if (!output) return;
  const model = entranceLinkModel(cachedRoutes, chooserState);
  chooserState = { slug: model.route?.slug || null, stop: model.stopOrder };
  if (updateStops) {
    const stopSelect = document.querySelector('#venue-entrance-stop');
    if (stopSelect) {
      stopSelect.disabled = !model.canSignage;
      stopSelect.innerHTML = renderStopOptions(model);
    }
  }
  output.innerHTML = renderChooserOutput(model);
}

function flashButtonCopied(button) {
  const label = button?.querySelector('span');
  if (!label) return;
  const prev = button.dataset.copyLabel || label.textContent;
  button.dataset.copyLabel = prev;
  label.textContent = I18n.t('ctrl_copied', 'Copied');
  clearTimeout(button._copyTimer);
  button._copyTimer = setTimeout(() => { label.textContent = prev; }, 2200);
}

function setChooserFeedback(text) {
  const node = document.querySelector('[data-venue-chooser-feedback]');
  if (node) node.textContent = text;
}

function bindChooserEvents() {
  if (eventsBound || typeof document === 'undefined' || isPrerender()) return;
  eventsBound = true;

  document.addEventListener('change', async (event) => {
    const control = event.target?.dataset?.venueChooser;
    if (!control) return;
    if (!cachedRoutes.length) await loadVenueRoutes();
    if (control === 'route') {
      chooserState = { slug: event.target.value, stop: null };
      paintChooser(true);
    } else if (control === 'stop') {
      chooserState = { ...chooserState, stop: event.target.value ? Number(event.target.value) : null };
      paintChooser(false);
    }
  });

  document.addEventListener('click', async (event) => {
    const copyBtn = event.target.closest?.('[data-venue-app-copy]');
    if (copyBtn) {
      if (copyBtn.disabled) return;
      const url = copyBtn.dataset.venueAppCopy || '';
      if (!url.startsWith(`${PILOT_ORIGIN}/routes/`)) return;
      const result = await copyLink(url);
      if (result.ok) {
        flashButtonCopied(copyBtn);
        setChooserFeedback(I18n.t('err_copy_ok', 'Link copied.'));
      } else {
        setChooserFeedback(I18n.t('err_copy_fail', 'Could not copy the link.'));
      }
      return;
    }

    const shareBtn = event.target.closest?.('[data-venue-app-share]');
    if (shareBtn) {
      if (shareBtn.disabled) return;
      const url = shareBtn.dataset.venueAppShare || '';
      if (!url.startsWith(`${PILOT_ORIGIN}/routes/`)) return;
      const title = shareBtn.dataset.venueAppTitle || 'Naarad';
      const result = await shareLink({ title, url });
      if (result.method === 'cancelled' || result.method === 'native') return;
      if (result.ok) {
        flashButtonCopied(shareBtn);
        setChooserFeedback(I18n.t('err_copy_ok', 'Link copied.'));
      } else {
        setChooserFeedback(I18n.t('err_copy_fail', 'Could not copy the link.'));
      }
    }
  });
}

bindChooserEvents();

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
      <h2 id="venue-checklist-title" class="section-title">${escapeHtml(I18n.t('venue_check_title', 'Ready your signage.'))}</h2>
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
  let chooserHtml = '';
  if (page.chooser) {
    const routes = await loadVenueRoutes();
    const selection = isPrerender()
      ? { slug: null, stop: null }
      : { slug: context.route ?? chooserState.slug, stop: context.stop ?? chooserState.stop };
    const model = entranceLinkModel(routes, selection);
    if (!isPrerender()) chooserState = { slug: model.route?.slug || null, stop: model.stopOrder };
    chooserHtml = renderEntranceChooser(routes, selection);
  }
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
    ${chooserHtml}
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
      description: 'Venue partner guide for museums, heritage sites and exhibitions on Naarad: public entrance-link chooser, QR signage instructions and on-site tips.',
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
