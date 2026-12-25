'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');

function loadCatalog(lang) {
  const source = fs.readFileSync(path.join(root, 'public', `i18n.${lang}.js`), 'utf8');
  const context = { window: {} };
  vm.runInNewContext(source, context);
  return context.window[`SHACKCORE_I18N_${lang.toUpperCase()}`];
}

function extractCommon() {
  const start = app.indexOf('  const MODE_HELP_COMMON = `');
  const end = app.indexOf('`;\n\n  const MODE_HELP = {', start);
  assert.ok(start >= 0 && end > start, 'MODE_HELP_COMMON introuvable');
  return vm.runInNewContext('`' + app.slice(start + '  const MODE_HELP_COMMON = `'.length, end + 1));
}

function extractModeHelp() {
  const start = app.indexOf('  const MODE_HELP = {');
  const end = app.indexOf('\n  };\n\n  function openModeHelp', start);
  return vm.runInNewContext('(' + app.slice(start + '  const MODE_HELP = '.length, end + 4) + ')');
}

function textNodes(html) {
  const out = [];
  let skip = 0;
  const tokens = html.match(/<[^>]*>|[^<]+/g) || [];
  for (const token of tokens) {
    if (token.startsWith('<')) {
      const closing = token.startsWith('</');
      const name = (token.match(/^<\/?\s*([a-z0-9-]+)/i) || [])[1];
      if (name && ['code', 'pre'].includes(name.toLowerCase())) {
        skip += closing ? -1 : (token.endsWith('/>') ? 0 : 1);
        if (skip < 0) skip = 0;
      }
      continue;
    }
    if (skip > 0) continue;
    const text = token
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&rsquo;/g, '’')
      .replace(/&#x27;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
    if (text && /[A-Za-zÀ-ÿ]/.test(text)) out.push(text);
  }
  return out;
}

const common = extractCommon();
const MODE_HELP = extractModeHelp();
const texts = new Set();
for (const entry of Object.values(MODE_HELP)) {
  for (const text of [entry.kicker, entry.title, ...textNodes(entry.html + common)]) texts.add(text.replace(/\s+/g, ' ').trim());
}
const radeStart = index.indexOf('<div class="cw-overlay floating-layer" id="radeHelpOverlay"');
const radeEnd = index.indexOf('<div class="cw-overlay floating-layer" id="modeHelpOverlay"', radeStart);
assert.ok(radeStart >= 0 && radeEnd > radeStart, 'AIDE RADE introuvable');
for (const text of textNodes(index.slice(radeStart, radeEnd))) texts.add(text);

function translated(text, catalog) {
  if (catalog.map && Object.prototype.hasOwnProperty.call(catalog.map, text)) return true;
  for (const pattern of catalog.patterns || []) {
    let re;
    try { re = new RegExp(pattern.re); } catch (_) { continue; }
    if (re.test(text)) return true;
  }
  return false;
}

test('AIDE : tous les guides sont traduits dans les cinq langues', () => {
  assert.ok(texts.size > 300, `contenu AIDE inattendu : ${texts.size} segments`);
  for (const lang of ['en', 'es', 'it', 'pt']) {
    const catalog = loadCatalog(lang);
    const missing = [...texts].filter((text) => !translated(text, catalog));
    assert.equal(missing.length, 0, `${lang} : ${missing.slice(0, 5).join(' | ')}`);
  }
});
