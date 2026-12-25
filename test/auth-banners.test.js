'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'public', 'auth-i18n.js'), 'utf8');
const context = { window: {} };
vm.runInNewContext(source, context);
const catalog = context.window.SHACKCORE_AUTH_I18N;
const app = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');

test('Les durées SWL sont formatées dans les cinq langues', () => {
  const start = app.indexOf('function fmtAuthDuration(seconds) {');
  let depth = 0;
  let end = -1;
  for (let i = start; i < app.length; i++) {
    if (app[i] === '{') depth += 1;
    else if (app[i] === '}') { depth -= 1; if (depth === 0) { end = i + 1; break; } }
  }
  assert.ok(start >= 0 && end > start, 'fmtAuthDuration introuvable');
  const src = app.slice(start, end);
  const expected = {
    fr: ['13 minutes et 20 secondes', '1 minute et 1 seconde'],
    en: ['13 minutes and 20 seconds', '1 minute and 1 second'],
    es: ['13 minutos y 20 segundos', '1 minuto y 1 segundo'],
    it: ['13 minuti e 20 secondi', '1 minuto e 1 secondo'],
    pt: ['13 minutos e 20 segundos', '1 minuto e 1 segundo'],
  };
  for (const [lang, forms] of Object.entries(expected)) {
    assert.equal(vm.runInNewContext(`(${src})(800)`, { authLanguage: () => lang }), forms[0]);
    assert.equal(vm.runInNewContext(`(${src})(61)`, { authLanguage: () => lang }), forms[1]);
  }
});

test('Les bannières d’occupation et de session SWL existent dans les cinq langues', () => {
  for (const lang of ['fr', 'en', 'es', 'it', 'pt']) {
    const rows = catalog[lang];
    assert.ok(rows, `catalogue ${lang} absent`);
    for (const key of ['ownerBanner', 'ownerBannerLan', 'ownerBannerRemote', 'guestBanner']) {
      assert.equal(typeof rows[key], 'string', `${lang}.${key} absent`);
      assert.ok(rows[key].length > 10, `${lang}.${key} trop court`);
    }
  }
  assert.match(app, /function fmtAuthDuration\(seconds\)/);
  assert.match(app, /const showBusyBanner = !pending && \(ownerPresent \|\| guestActive\);/);
});
