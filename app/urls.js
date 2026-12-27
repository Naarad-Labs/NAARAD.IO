/* The address of every page, in one place.
 *
 *   /                       home
 *   /routes/                the route catalogue; ?q= fills its search
 *   /explore/               where to start: themes, collections, a few routes (the catalogue is /routes/)
 *   /routes/<slug>/         a route; the open stop is a query, ?stop=3
 *   /stories/               the story index
 *   /stories/<slug>/        a story
 *   /creators/  /journey/  /about/
 *   /blog/  /blog/<slug>/   reserved for the blog
 *
 * Views build their links from here and main.js resolves addresses against
 * the same scheme, so a link and the page it opens cannot drift apart. The
 * addresses of the single-document site that came before (/?route=x,
 * /?story=x, /?view=v, and its /route/x and /story/x forms) are converted by
 * legacyTarget().
 */

export const ORIGIN = 'https://naarad.io';
export const PILOT_ORIGIN = 'https://app.naarad.io';
export const PILOT_VISITOR_SIGNIN = `${PILOT_ORIGIN}/journey/?accounts=on`;
export const PILOT_CREATOR_SIGNIN = `${PILOT_ORIGIN}/creators/?accounts=on`;
export const PILOT_VENUE_PORTAL = `${PILOT_ORIGIN}/venue/?account=on`;

export const SECTIONS = ['explore', 'routes', 'stories', 'creators', 'venues', 'journey', 'about'];

const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/i;
const STRIP_RETURN = new Set(['accounts', 'account', 'offline-bundles']);

export const isValidSlug = (slug) => SLUG_RE.test(String(slug || ''));
export const routeStatus = (route) => (route?.hasStops ? 'published' : 'preview');

export function safeReturnPath(raw, origin = ORIGIN, fallback = '/explore/') {
  const clean = String(raw || '').trim();
  if (!clean) return fallback;
  let base;
  try { base = new URL(origin); } catch { return fallback; }
  let target;
  try { target = new URL(clean, base); } catch { return fallback; }
  if (!/^https?:$/.test(target.protocol) || target.origin !== base.origin) return fallback;
  for (const key of [...target.searchParams.keys()]) {
    if (STRIP_RETURN.has(key.toLowerCase())) target.searchParams.delete(key);
  }
  const search = target.searchParams.toString();
  return `${normalPath(target.pathname)}${search ? `?${search}` : ''}`;
}

export function pilotExploreUrl({ lang = null, acceptedLangs = [] } = {}) {
  const url = new URL('/explore/', PILOT_ORIGIN);
  const clean = String(lang || '').trim().toLowerCase();
  if (clean && Array.isArray(acceptedLangs) && acceptedLangs.includes(clean)) url.searchParams.set('lang', clean);
  return url.href;
}

export function pilotRouteUrl(route, { stop = null, lang = null, acceptsLang = false } = {}) {
  const slug = String(route?.slug || '').trim();
  if (!isValidSlug(slug)) return pilotExploreUrl();
  const url = new URL(`/routes/${segment(slug)}/`, PILOT_ORIGIN);
  const num = Number(stop);
  if (route?.hasStops && Number.isInteger(num) && num > 1 && route.stops?.some((item) => item.order === num)) {
    url.searchParams.set('stop', String(num));
  }
  const cleanLang = String(lang || '').trim().toLowerCase();
  const published = route?.hasStops && Array.isArray(route?.languages) && route.languages.includes('en') ? ['en'] : [];
  if (acceptsLang && cleanLang && published.includes(cleanLang)) {
    url.searchParams.set('lang', cleanLang);
  }
  return url.href;
}

const segment = (slug) => encodeURIComponent(String(slug));

export const sectionPath = (name) => (name === 'home' ? '/' : `/${segment(name)}/`);

/** The catalogue, with its search filled in when there is a query. */
export function cataloguePath(query = '', base = '/routes/', extra = {}) {
  const clean = String(query || '').trim();
  const params = new URLSearchParams(clean ? { q: clean } : {});
  for (const [key, value] of Object.entries(extra || {})) {
    if (value != null && String(value).trim() !== '') params.set(key, String(value).trim());
  }
  const text = params.toString();
  return text ? `${base}?${text}` : base;
}

export function routePath(slug, stop = null) {
  const num = Number(stop);
  const valid = Number.isInteger(num) && num > 0 ? num : null;
  return `/routes/${segment(slug)}/${valid ? `?stop=${valid}` : ''}`;
}

export const storyPath = (slug) => `/stories/${segment(slug)}/`;
export const collectionPath = (slug) => `/collections/${segment(slug)}/`;

export const absoluteUrl = (path) => new URL(path, ORIGIN).href;

/**
 * The form a page is known by: /about -> /about/, /index.html -> /,
 * /routes/x/index.html -> /routes/x/. Paths with a file extension are left
 * alone; they are files, not pages.
 */
export function normalPath(pathname) {
  let path = pathname.replace(/\/index\.html$/, '/');
  if (!path.endsWith('/') && !/\.[a-z0-9]+$/i.test(path)) path += '/';
  return path;
}

/**
 * The clean address an old one stands for, or null when the address is not
 * an old one. Takes a URL; returns a path with its query and hash.
 */
export function legacyTarget(url) {
  const params = url.searchParams;
  const hash = url.hash || '';
  const path = url.pathname;

  if (path === '/' || path === '/index.html') {
    const route = params.get('route');
    const story = params.get('story');
    const view = params.get('view');
    if (route) return routePath(route, Number(params.get('stop')) || null) + hash;
    if (story) return storyPath(story) + hash;
    if (view) return (SECTIONS.includes(view) ? sectionPath(view) : '/') + hash;
    // The old header search sent its query to the homepage.
    if (params.get('q')) return cataloguePath(params.get('q')) + hash;
  }

  if (/^\/venue\/?$/.test(path)) return sectionPath('venues') + hash;

  const old = path.match(/^\/(route|story)\/([^/]+)\/?$/);
  if (old) {
    let slug;
    try { slug = decodeURIComponent(old[2]); } catch { return null; }   // a malformed escape names nothing
    const stop = Number(params.get('stop')) || null;
    return (old[1] === 'route' ? routePath(slug, stop) : storyPath(slug)) + hash;
  }
  return null;
}
