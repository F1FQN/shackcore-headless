'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('première installation : champs obligatoires et endpoint dédié', () => {
  const html = read('public/index.html');
  const server = read('server.js');
  const { DEFAULTS, publicConfig } = require('../lib/config');

  for (const id of ['setupModel', 'setupCall', 'setupOperator', 'setupNationality', 'setupTimezone', 'setupQra', 'setupSubmit']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(server, /\/api\/setup/);
  assert.match(server, /setupComplete/);
  assert.match(html, /id="rigModelLabel"/);
  assert.match(html, /id="startupRigModel"/);
  assert.match(read('public/app.js'), /applyRigBranding/);
  assert.match(server, /ShackCore \$\{VERSION\}|APP_NAME = 'ShackCore'/);
  assert.equal(DEFAULTS.setupComplete, false);
  assert.equal(publicConfig(DEFAULTS).setupComplete, false);
  for (const key of ['callsign', 'operator', 'nationality', 'country', 'timezone', 'qra']) {
    assert.equal(DEFAULTS.station[key], '', `station.${key} doit être vide par défaut`);
  }
});

test('profil opérateur : langue française et liste de fuseaux défilante', () => {
  const html = read('public/index.html');
  const app = read('public/app.js');
  const css = read('public/styles.css');

  // Le champ « Pays » est devenu « Langue » (liste, français uniquement).
  assert.doesNotMatch(html, /Nationalité/);
  assert.doesNotMatch(html, />Pays\s*</);
  assert.match(html, /Langue\s*<select id="setupNationality" required>/);
  assert.match(html, /Langue\s*<select id="cfgNationality">/);
  assert.match(html, /id="setupNationality"[^>]*required/);
  assert.match(html, /<option value="Français">Français<\/option>/);

  // Plus de <datalist> natif : deux sélecteurs de fuseau défilants.
  assert.doesNotMatch(html, /setupTzList|id="tzList"/);
  assert.equal((html.match(/data-tz-combo/g) || []).length, 2);
  assert.match(app, /function initTzCombos/);
  assert.match(app, /Intl\.supportedValuesOf\('timeZone'\)/);
  assert.match(css, /\.tz-list\s*\{[^}]*overflow-y:\s*auto/);
  assert.match(css, /::-webkit-scrollbar\s*\{[^}]*width:\s*14px/);
  assert.doesNotMatch(css, /\.tz-list::-webkit-scrollbar/);
});


test('pas VFO par défaut : 100 Hz', () => {
  const { HamlibRig } = require('../lib/hamlib-rig');
  const rig = Object.create(HamlibRig.prototype);
  // La valeur est dans l'état initial construit par le constructeur du backend.
  // On vérifie la source pour ne pas ouvrir de port série dans le test.
  const src = read('lib/hamlib-rig.js');
  assert.match(src, /tuneStep:\s*100,/);
  assert.match(read('lib/demo-rig.js'), /tuneStep:\s*100,/);
});

test('bandeau : crédit F1FQN fixe quel que soit l’indicatif', () => {
  const app = read('public/app.js');
  assert.match(app, /setText\('footerAppAuthor', 'by F1FQN'\)/);
  assert.doesNotMatch(app, /footerAppAuthor', call \?/);
});
