const memory = new Map();

const isPrerender = () => Boolean(globalThis.__NAARAD_PRERENDER__);

export function loadPrefs(key) {
  if (isPrerender()) return null;
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    }
  } catch {}
  return memory.get(key) || null;
}

export function savePrefs(key, value) {
  if (isPrerender()) return;
  if (!value || !Object.keys(value).length) {
    clearPrefs(key);
    return;
  }
  memory.set(key, { ...value });
  try { globalThis.localStorage?.setItem(key, JSON.stringify(value)); } catch {}
}

export function clearPrefs(key) {
  memory.delete(key);
  if (isPrerender()) return;
  try { globalThis.localStorage?.removeItem(key); } catch {}
}
