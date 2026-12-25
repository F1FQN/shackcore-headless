'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('public/index.html', 'utf8');
const app = fs.readFileSync('public/app.js', 'utf8');
const css = fs.readFileSync('public/styles.css', 'utf8');

test('JS8 : la réception occupe la hauteur disponible en paysage', () => {
  assert.match(html, /<section class="js8-log-card">/);
  assert.match(css, /@media \(orientation: landscape\) and \(min-aspect-ratio: 1\/1\)/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.js8-window \{ overflow-y: hidden; \}/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.js8-window \.cw-spectrum-card \{ flex-basis: 90px; \}/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.js8-window \.js8-log-card \{ flex: 1; min-height: 0; overflow: hidden; \}/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.js8-window \.js8-side \{ overflow-y: auto; \}/);
});

test('RADE : bloc QSY agrandi, gains dupliqués retirés et titre V1/V2', () => {
  assert.match(html, /id="radeFreqTitle">FRÉQUENCES QSY RADE V1<\/h3>/);
  assert.match(app, /FRÉQUENCES QSY RADE \$\{v2 \? 'V2' : 'V1'\}/);
  assert.ok(!/class="rade-gains"/.test(html));
  assert.ok(!/id="radeMic"/.test(html));
  assert.ok(!/id="radeOut"/.test(html));
  // Le sélecteur de version ne reste plus sur la ligne du titre, qui ne se
  // replie plus et laisse ainsi plus de hauteur à la liste QSY.
  assert.match(html, /id="radeSwitch"/);
  const switchPos = html.indexOf('id="radeSwitch"');
  const toolStart = html.lastIndexOf('class="cw-macro-tools', switchPos);
  const headEnd = html.indexOf('</header>', toolStart);
  assert.ok(toolStart > 0 && headEnd > toolStart, 'le sélecteur RADE est dans la barre doutils');
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.rade-window \.cw-head \{ gap: 8px; \}/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.rade-window \.cw-smeter \{ flex-basis: 168px; width: 168px; padding: 0 4px; \}/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.rade-window \.rade-info-card \{ gap: 6px; \}/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.rade-window \.cw-foot \{ display: none; \}/);
});


test('RADE : indicateurs compacts sur une ligne et spectres avant les actions', () => {
  assert.match(css, /\.rade-grid \{ display: grid; grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); gap: 6px; padding: 2px 0; \}/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.rade-window \.rade-grid b \{ font-size: 15px; \}/);
  assert.match(css, /\.rade-status-card > \.rade-spectra \{ order: 4; \}/);
  assert.match(css, /\.rade-status-card > \.rade-actions \{ order: 5; \}/);
  assert.doesNotMatch(css, /\.rade-actions \{[^}]*position: sticky;/s);
  // Ordre du DOM : les spectres sont remontés avant les boutons.
  const card = html.slice(html.indexOf('<section class="rade-status-card">'), html.indexOf('<section class="rade-info-card'));
  assert.ok(card.indexOf('class="rade-spectra"') >= 0);
  assert.ok(card.indexOf('class="rade-spectra"') < card.indexOf('class="rade-actions"'));
});
