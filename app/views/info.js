/* About, the not-found page, and anything else that is a page of prose,
   usually with a picture. */

import { picture, escapeHtml } from '../media.js';
import { icon } from '../icons.js';
import { sectionPath } from '../urls.js';
import * as Seo from '../seo.js';

const HERO_SIZES = '(max-width: 1023px) 100vw, 46vw';

const PAGES = {
  about: {
    eyebrow: 'About Naarad',
    title: 'Explore. Listen. <br><span class="accent">Connect.</span>',
    lede: 'Naarad is a heritage atlas for India: walking routes with the stories of the places they pass, told at the places themselves.',
    photo: 'hampi-chariot-wheel',
    actions: [{ label: 'Explore routes', view: 'routes' }],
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
    eyebrow: 'Venue partners',
    title: 'Guides for museums, <br><span class="accent">sites and exhibitions.</span>',
    lede: 'Connect visitors at your entrance straight to a published Naarad walking route, and sign in to the venue partner portal to view and export anonymous walk counts for your venue.',
    photo: 'hampi-gopuram',
    actions: [
      { label: 'Open venue partner portal', href: 'https://app.naarad.io/venue/?account=on', primary: true },
      { label: 'Browse public routes', view: 'routes' },
    ],
    sections: [
      {
        heading: 'Partner workflow',
        body: 'Everything a venue team needs is ready in three practical steps, without forcing visitors to download a separate app.',
        points: [
          'Sign in at the venue partner portal to check and export anonymous walk counts for your venue.',
          'Print a QR code pointing to your route page on naarad.io at the ticket counter, foyer or first gallery.',
          'Let visitors open, read and listen as guests immediately; signing in is optional and separate from browsing.',
        ],
      },
      {
        heading: 'QR scan-to-tour instructions',
        body: 'Link entrance signage directly to the public route address (such as /routes/hampi-heritage-trail/) or to a specific stop (?stop=2).',
        points: [
          'Visitors scan with their phone camera and open the walk in their mobile browser with no login gate.',
          'Place QR signs where mobile signal is reliable so the route page and written stop stories load cleanly at the start.',
          'Test the printed link on both iOS and Android cameras before putting signage on display.',
        ],
      },
      {
        heading: 'On-site and offline visitor guidance',
        body: 'Share accurate expectations on signage so visitors know what works when reception drops indoors.',
        points: [
          'Once a visitor opens a route online, the page and cached stop text stay readable if signal drops, and device read-aloud works from that written text.',
          'Interactive map tiles require a live data connection; downloadable offline map packs and recorded audio bundles are not part of this release.',
          'Remind visitors to bring headphones for quiet galleries and keep the browser tab open as they walk.',
        ],
      },
    ],
    roles: [
      {
        eyebrow: 'Venue partners',
        heading: 'Museums, sites and exhibitions',
        copy: 'View and export anonymous walk counts for your own venue.',
        primary: { label: 'Venue partner portal', href: 'https://app.naarad.io/venue/?account=on', primary: true },
      },
      {
        eyebrow: 'Creators and narrators',
        heading: 'Historians, guides and residents',
        copy: 'Draft stop stories locally in the browser or sign in to Creator Studio to submit drafts for review.',
        primary: { label: 'Creator Studio sign-in', href: 'https://app.naarad.io/creators/?accounts=on' },
        secondary: { label: 'Open drafting space', view: 'creators' },
      },
      {
        eyebrow: 'Visitors and guests',
        heading: 'Walkers and museum guests',
        copy: 'Browse published routes free with no account, or sign in on the visitor app to sync your journey.',
        primary: { label: 'Explore free as guest', view: 'explore' },
        secondary: { label: 'Visitor sign-in', href: 'https://app.naarad.io/journey/?accounts=on' },
      },
    ],
  },
  // What 404.html shows for an address that has no page.
  'not-found': {
    eyebrow: 'Page not found',
    title: 'This page is not <br><span class="accent">on the map.</span>',
    lede: 'The address may be mistyped, or the page may have moved. Every route and story on Naarad is listed on the pages below.',
    photo: null,
    actions: [{ label: 'Browse routes', view: 'routes' }, { label: 'Read the stories', view: 'stories' }, { label: 'Venue partners', view: 'venues' }],
    sections: [],
  },
};

function actionLink(action, primaryDefault = false) {
  const href = action.href || sectionPath(action.view);
  const viewAttr = action.view ? ` data-view="${action.view}"` : '';
  const isPrimary = action.primary ?? primaryDefault;
  return `<a class="button${isPrimary ? ' button-primary' : ''}${action.small ? ' button-sm' : ''}" href="${escapeHtml(href)}"${viewAttr}>${escapeHtml(action.label)} ${icon('arrow')}</a>`;
}

export async function render(context) {
  const page = PAGES[context.view] || PAGES.about;
  return `<div class="info-page">
    <header class="info-hero dither-band${page.photo ? '' : ' is-plain'}" data-dither="sand">
      <div class="info-hero-copy">
        <p class="eyebrow eyebrow-mark">${escapeHtml(page.eyebrow)}</p>
        <h1 class="display">${page.title}</h1>
        <p class="lede">${escapeHtml(page.lede)}</p>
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
        <h2 class="eyebrow eyebrow-mark">${escapeHtml(section.heading)}</h2>
        <p>${escapeHtml(section.body)}</p>
        ${section.points?.length ? `<ol class="info-list">${section.points.map((point) => `<li>${escapeHtml(point)}</li>`).join('')}</ol>` : ''}
      </section>`).join('')}
    </div>` : ''}
    ${page.roles?.length ? `<section class="info-roles" aria-labelledby="info-roles-title">
      <div class="info-roles-head">
        <p class="eyebrow eyebrow-mark">Choose the right entry</p>
        <h2 id="info-roles-title" class="section-title">Separate entry points by role.</h2>
      </div>
      <div class="info-role-grid">
        ${page.roles.map((role) => `<article class="info-role-card">
          <p class="eyebrow">${escapeHtml(role.eyebrow)}</p>
          <h3>${escapeHtml(role.heading)}</h3>
          <p>${escapeHtml(role.copy)}</p>
          <div class="info-role-actions">
            ${actionLink({ ...role.primary, small: true }, false)}
            ${role.secondary ? `<a class="text-link" href="${escapeHtml(role.secondary.href || sectionPath(role.secondary.view))}"${role.secondary.view ? ` data-view="${role.secondary.view}"` : ''}>${escapeHtml(role.secondary.label)} ${icon('arrow')}</a>` : ''}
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
