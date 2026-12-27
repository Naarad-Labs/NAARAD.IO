const STRIP_PARAMS = new Set(['accounts', 'account', 'offline-bundles']);

export function publicShareUrl(rawPath = '', origin = 'https://naarad.io') {
  let base;
  try { base = new URL(origin); } catch { return null; }
  if (!/^https?:$/.test(base.protocol)) return null;
  let target;
  try { target = new URL(rawPath || '/', base); } catch { return null; }
  if (!/^https?:$/.test(target.protocol) || target.origin !== base.origin) return null;
  for (const key of [...target.searchParams.keys()]) {
    if (STRIP_PARAMS.has(key.toLowerCase())) target.searchParams.delete(key);
  }
  return target.href;
}

export async function copyLink(url, { nav = globalThis.navigator, doc = globalThis.document } = {}) {
  if (!url) return { ok: false, method: 'none' };
  if (typeof nav?.clipboard?.writeText === 'function') {
    try {
      await nav.clipboard.writeText(url);
      return { ok: true, method: 'clipboard' };
    } catch {}
  }
  if (doc?.createElement && doc.body && typeof doc.execCommand === 'function') {
    const field = doc.createElement('textarea');
    field.value = url;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    field.style.pointerEvents = 'none';
    doc.body.append(field);
    field.select();
    field.setSelectionRange?.(0, url.length);
    let copied = false;
    try { copied = Boolean(doc.execCommand('copy')); } catch { copied = false; }
    field.remove();
    if (copied) return { ok: true, method: 'execCommand' };
  }
  return { ok: false, method: 'none' };
}

export async function shareLink({ title = 'Naarad', url, nav = globalThis.navigator, doc = globalThis.document } = {}) {
  if (!url) return { ok: false, method: 'none' };
  if (typeof nav?.share === 'function') {
    try {
      await nav.share({ title, url });
      return { ok: true, method: 'native' };
    } catch (error) {
      if (error?.name === 'AbortError') return { ok: false, method: 'cancelled' };
    }
  }
  return copyLink(url, { nav, doc });
}
