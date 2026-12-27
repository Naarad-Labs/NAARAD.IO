import { escapeHtml } from './media.js';

export const LOCALE_KEY = 'naarad.ui-locale.v1';
export const LOCALES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
];

const SUPPORTED = new Set(LOCALES.map((item) => item.code));
const LANG_FALLBACKS = {
  en: 'English', hi: 'Hindi', ta: 'Tamil', te: 'Telugu',
  kn: 'Kannada', ml: 'Malayalam', mr: 'Marathi', bn: 'Bengali', gu: 'Gujarati',
};
export const LANGUAGE_CODES = Object.keys(LANG_FALLBACKS);
let current = null;
let dict = null;
let loading = null;

const isPrerender = () => Boolean(globalThis.__NAARAD_PRERENDER__);

export function normalizeLocale(value) {
  const code = String(value || '').trim().toLowerCase().split(/[-_]/)[0];
  return SUPPORTED.has(code) ? code : 'en';
}

export function getLocale() {
  if (isPrerender()) return 'en';
  if (current) return current;
  try {
    const saved = globalThis.localStorage?.getItem(LOCALE_KEY);
    if (saved) current = normalizeLocale(saved);
  } catch {}
  return current || 'en';
}

export async function loadLocales() {
  if (dict) return dict;
  loading ||= fetch('/content/locales.json', { cache: 'no-cache' })
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      if (data && typeof data === 'object' && Object.keys(data).length) {
        dict = data;
        return dict;
      }
      loading = null;
      return dict || {};
    })
    .catch(() => { loading = null; return dict || {}; });
  return loading;
}

export async function setLocale(value) {
  const next = normalizeLocale(value);
  current = next;
  if (!isPrerender()) {
    try { globalThis.localStorage?.setItem(LOCALE_KEY, next); } catch {}
    if (typeof document !== 'undefined') document.documentElement.lang = next;
  }
  if (next !== 'en') await loadLocales();
  return next;
}

export function t(key, fallback = '', locale = getLocale()) {
  const code = normalizeLocale(locale);
  return dict?.[code]?.[key] || dict?.en?.[key] || fallback || key;
}

export function languageName(code, locale = getLocale()) {
  const clean = String(code || '').trim().toLowerCase();
  const fallback = LANG_FALLBACKS[clean] || clean;
  return LANG_FALLBACKS[clean] ? t(`lang_${clean}`, fallback, locale) : fallback;
}

export const contentLangAttr = (locale = getLocale()) => (normalizeLocale(locale) !== 'en' ? ' lang="en"' : '');

export function localeNotice(locale = getLocale()) {
  if (normalizeLocale(locale) === 'en') return '';
  return `<p class="locale-note data-note">${escapeHtml(t('disc_content_note', 'Interface language only. Published route stories and site notes remain in English.', locale))}</p>`;
}
