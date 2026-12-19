'use strict';

/**
 * Vérification de version ShackCore.
 *
 * Le manifeste est publié par shackcore.eu et ne contient aucune donnée
 * personnelle : version courante, pages de téléchargement localisées.
 */

const DEFAULT_SITE_URL = 'https://shackcore.eu';

function parseVersion(value) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(value || '').trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

function comparePrerelease(a, b) {
  if (!a.length && !b.length) return 0;
  if (!a.length) return 1;
  if (!b.length) return -1;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    if (a[i] === undefined) return -1;
    if (b[i] === undefined) return 1;
    const an = /^\d+$/.test(a[i]) ? Number(a[i]) : null;
    const bn = /^\d+$/.test(b[i]) ? Number(b[i]) : null;
    if (an !== null && bn !== null) {
      if (an !== bn) return an < bn ? -1 : 1;
    } else if (an !== null) {
      return -1;
    } else if (bn !== null) {
      return 1;
    } else if (a[i] !== b[i]) {
      return a[i] < b[i] ? -1 : 1;
    }
  }
  return 0;
}

function compareVersions(a, b) {
  const left = typeof a === 'string' ? parseVersion(a) : a;
  const right = typeof b === 'string' ? parseVersion(b) : b;
  if (!left || !right) return 0;
  for (const key of ['major', 'minor', 'patch']) {
    if (left[key] !== right[key]) return left[key] < right[key] ? -1 : 1;
  }
  return comparePrerelease(left.prerelease, right.prerelease);
}

function normalizeSiteUrl(value) {
  try {
    const url = new URL(String(value || DEFAULT_SITE_URL));
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url;
  } catch (_) {
    return null;
  }
}

function validateManifest(data, siteUrl) {
  if (!data || typeof data !== 'object' || data.product !== 'ShackCore') return null;
  if (!parseVersion(data.version)) return null;
  if (!data.downloadPages || typeof data.downloadPages !== 'object') return null;
  const origin = siteUrl.origin;
  const pages = {};
  for (const [locale, href] of Object.entries(data.downloadPages)) {
    if (!['fr', 'en', 'es', 'it', 'pt'].includes(locale) || typeof href !== 'string') continue;
    try {
      const parsed = new URL(href);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      if (parsed.origin !== origin) continue;
      pages[locale] = parsed.toString();
    } catch (_) {}
  }
  if (!Object.keys(pages).length) return null;
  return { version: data.version, downloadPages: pages };
}

async function fetchManifest(siteUrl, currentVersion, options = {}) {
  const base = normalizeSiteUrl(siteUrl) || normalizeSiteUrl(DEFAULT_SITE_URL);
  if (!base) return { ok: false, available: false, error: 'invalid_site_url' };
  const endpoint = new URL('/api/version', base);
  endpoint.searchParams.set('current', String(currentVersion || ''));
  const timeoutMs = Math.max(1000, Math.min(Number(options.timeoutMs) || 4000, 15000));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': `ShackCore/${currentVersion || 'unknown'}`,
      },
      signal: controller.signal,
      redirect: 'error',
    });
    if (!response.ok) return { ok: false, available: false, error: `http_${response.status}` };
    const text = await response.text();
    if (text.length > 128 * 1024) return { ok: false, available: false, error: 'manifest_too_large' };
    let data;
    try { data = JSON.parse(text); } catch (_) { return { ok: false, available: false, error: 'invalid_json' }; }
    const manifest = validateManifest(data, base);
    if (!manifest) return { ok: false, available: false, error: 'invalid_manifest' };
    const available = compareVersions(manifest.version, currentVersion) > 0;
    return {
      ok: true,
      available,
      currentVersion: String(currentVersion || ''),
      latestVersion: manifest.version,
      downloadPages: manifest.downloadPages,
      checkedAt: Date.now(),
    };
  } catch (err) {
    return { ok: false, available: false, error: err.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  DEFAULT_SITE_URL,
  parseVersion,
  compareVersions,
  validateManifest,
  fetchManifest,
};
