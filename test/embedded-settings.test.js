'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');

test('AUDIO et MENU de la barre supérieure demandent un affichage intégré', () => {
  assert.match(html, /<button class="top-button" data-open-settings="audio" data-settings-embedded="1"/);
  assert.match(html, /<button class="top-button primary" data-open-settings="conn" data-settings-embedded="1"/);
  assert.match(app, /embedded: settingsBtn\.dataset\.settingsEmbedded === '1'/);
  assert.match(app, /function embedSettingsModal\(\)/);
  assert.match(app, /function releaseSettingsModal\(\)/);
  assert.match(app, /state\.settingsEmbedded = embedded;/);
  assert.match(app, /if \(state\.settingsEmbedded\) \{\s*\n\s*state\.settingsEmbedded = false;\s*\n\s*releaseSettingsModal\(\);/);
});

test('Le panneau de réglages est stylé dans l’écran du poste', () => {
  assert.match(css, /\.screen\.settings-embedded > #settingsModal:not\(\[hidden\]\)/);
  assert.match(css, /\.screen\.settings-embedded > #settingsModal \.modal-card/);
  assert.match(app, /if \(state\.settingsOpen && state\.settingsEmbedded\) closeSettings\(\);/);
});

test('Le softkey AUDIO du bas du spectrum est supprimé et les 6 boutons remplissent la ligne', () => {
  const softkeys = html.slice(html.indexOf('class="screen-softkeys"'), html.indexOf('<div class="screen-popover modes"'));
  assert.doesNotMatch(softkeys, /data-open-settings="audio"/);
  assert.doesNotMatch(softkeys, />AUDIO</);
  for (const label of ['SCOPE', 'SPECTRUM', 'AUTO TUNE', 'SPAN', 'HOLD', 'METER']) {
    assert.ok(softkeys.includes(label), `${label} manquant`);
  }
  const block = css.slice(css.indexOf('.screen-softkeys {'), css.indexOf('.screen-popover {'));
  assert.match(block, /display: flex;/);
  assert.match(block, /flex: 1 1 0;/);
  assert.doesNotMatch(block, /repeat\(7/);
});

test('MÉMOIRES n’a plus de taille ni d’interlettrage propres', () => {
  const rule = css.slice(css.indexOf('.deck-keys .key.mem-key'), css.indexOf('}', css.indexOf('.deck-keys .key.mem-key')) + 1);
  assert.match(rule, /min-width: 0;/);
  assert.doesNotMatch(rule, /font-size|letter-spacing|font-family/);
});
