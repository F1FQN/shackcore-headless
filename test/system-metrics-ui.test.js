'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public', 'styles.css'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

test('métriques : bandeau propriétaire, micro-barres centrées et API réservée', () => {
  assert.match(index, /id="footerResources" hidden aria-label="Ressources du serveur"/);
  for (const id of ['resCpuMetric', 'resCpuValue', 'resCpuBar', 'resRamMetric', 'resRamValue', 'resRamBar', 'resDiskMetric', 'resDiskLabel', 'resDiskValue', 'resDiskBar', 'resDiskUnit']) {
    assert.match(index, new RegExp(`id="${id}"`));
  }
  assert.match(app, /state\.auth\.role === 'owner' && !state\.auth\.pending/);
  assert.match(app, /async function refreshSystemMetrics/);
  assert.match(app, /api\('\/api\/system'\)/);
  assert.match(app, /setInterval\(refreshSystemMetrics, 2000\)/);
  assert.match(app, /function syncSystemMetrics/);
  assert.match(app, /syncSystemMetrics\(\);/);
  assert.match(server, /if \(req\.method === 'GET' && p === '\/api\/system'\)/);
  assert.match(server, /if \(req\.shackAccess\?\.role !== 'owner'\) return json\(res, 403, \{ ok: false, error: 'owner_only' \}\);\n    try \{\n      return json\(res, 200, \{ ok: true, \.\.\.\(await getSystemMetrics/);
  const guestBlock = server.slice(server.indexOf('function guestApiAllowed'), server.indexOf('const GUEST_COMMAND_ACTIONS'));
  assert.doesNotMatch(guestBlock, /\/api\/system/);
});

test('métriques : micro-barres centrées entre CAT et la version', () => {
  assert.match(css, /\.rig-foot \{ column-gap: 0; \}/);
  assert.match(css, /\.rig-foot \.status-left \{\s*display: grid;\s*grid-template-columns: auto minmax\(0, 1fr\);/);
  assert.match(css, /\.status-resources \{\s*display: flex;\s*align-items: center;\s*justify-self: center;/);
  assert.match(css, /\.res-bar-free i \{ background: var\(--green\); \}/);
  assert.match(css, /\.res-metric\.warn \.res-bar i \{ background: var\(--amber\); \}/);
  assert.match(css, /\.res-metric\.crit \.res-bar i \{ background: var\(--red\); \}/);
});

test('métriques : libellés traduits et propriétaire seulement', () => {
  for (const lang of ['en', 'es', 'it', 'pt']) {
    const catalog = fs.readFileSync(path.join(root, 'public', `i18n.${lang}.js`), 'utf8');
    assert.match(catalog, /"Ressources du serveur":"[^"]+"/);
    assert.match(catalog, /"Go libres":"[^"]+"/);
  }
  assert.doesNotMatch(app, /setText\('resCpuValue',[^\n]*isGuest/);
});
