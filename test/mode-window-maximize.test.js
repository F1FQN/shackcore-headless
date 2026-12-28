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
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.js8-window \.cw-spectrum-card \{ flex-basis: 220px; \}/);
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
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.rade-window \.rade-info-card \{ gap: 6px; align-self: start; \}/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.rade-window \.cw-foot \{ display: none; \}/);
});


test('RADE : indicateurs compacts sur une ligne et actions avant les spectres', () => {
  assert.match(css, /\.rade-grid \{ display: grid; grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); gap: 6px; padding: 2px 0; \}/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.rade-window \.rade-grid b \{ font-size: 15px; \}/);
  assert.match(css, /\.rade-status-card > \.rade-actions \{ order: 2; \}/);
  assert.match(css, /\.rade-status-card > \.rade-message-row \{ order: 3; \}/);
  assert.match(css, /\.rade-status-card > \.rade-spectra \{ order: 4; \}/);
  assert.doesNotMatch(css, /\.rade-actions \{[^}]*position: sticky;/s);
  // Ordre du DOM : les actions remplacent la ligne de statut avant le message.
  const card = html.slice(html.indexOf('<section class="rade-status-card">'), html.indexOf('<section class="rade-info-card'));
  assert.ok(card.indexOf('class="rade-actions"') >= 0);
  assert.ok(card.indexOf('class="rade-actions"') < card.indexOf('class="rade-message-row"'));
  assert.ok(card.indexOf('class="rade-message-row"') < card.indexOf('class="rade-spectra"'));
});


test('RADE : barre d’outils à gauche, état retiré et actions sur une ligne', () => {
  assert.ok(!/id="radeState"/.test(html));
  assert.ok(!/id="radeStatus"/.test(html));
  assert.ok(!/ÉTAT RADE/.test(html));
  assert.match(css, /\.rade-tool-row \.cw-row-actions \{ margin-left: 0; justify-content: flex-start; \}/);
  assert.match(css, /\.rade-actions \{ display: flex; gap: 4px; flex-wrap: nowrap; margin-top: 0; \}/);
  assert.match(css, /\.rade-actions \.btn \{ flex: 1 1 0; min-width: 0; min-height: 30px; padding: 2px 4px; font-size: 8px; line-height: 1\.15; white-space: normal; \}/);
});

test('QSY : pas de défilement interne, la liste s’étend en hauteur', () => {
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.rade-window \.rade-freq-list \{ flex: 0 0 auto; min-height: 0; overflow: visible; \}/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.rade-window \.rade-layout \{ grid-template-rows: auto; align-items: start; \}/);
  assert.match(css, /@media \(orientation: portrait\), \(max-aspect-ratio: 1\/1\) \{\n  \.screen\.mode-embedded > \.cw-overlay \.rade-window \.rade-actions \.btn \{\n    font-size: 9px;/);
});

test('RÉGLAGES : la carte remplit la colonne avec le même espacement que FILTRES/MÉMOIRES', () => {
  assert.match(css, /\.col-left > \.left-controls \{\n  flex: 1 1 0;\n  margin-top: 6px;\n  align-items: stretch;\n\}/);
  assert.match(css, /\.col-left > \.left-controls \.pot-matrix-a \{\n  flex: 1 1 auto;\n  margin-top: 0;/);
  assert.match(css, /\.pot-matrix-a \.pot-grid \{\n  flex: 1 1 auto;\n  justify-content: space-between;\n  padding-top: 12px;\n  padding-bottom: 4px;\n\}/);
});


test('RADE : les actions remplacent la ligne de statut et le message fait la taille de CLEAR', () => {
  const card = html.slice(html.indexOf('<section class="rade-status-card">'), html.indexOf('<section class="rade-info-card'));
  const actions = card.indexOf('class="rade-actions"');
  const message = card.indexOf('class="rade-message-row"');
  const spectra = card.indexOf('class="rade-spectra"');
  assert.ok(actions > card.indexOf('class="rade-grid"'));
  assert.ok(actions < message && message < spectra);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.rade-window \.rade-message-row input,\n\.screen\.mode-embedded > \.cw-overlay \.rade-window \.rade-message-row \.rade-clear \{ height: 27px; \}/);
});

test('RÉGLAGES : gap sous le titre et fader microphone USB', () => {
  assert.match(css, /\.pot-matrix-a \.pot-grid \{\n  flex: 1 1 auto;\n  justify-content: space-between;\n  padding-top: 12px;\n  padding-bottom: 4px;\n\}/);
  assert.match(html, /<span>GAIN MICRO USB<\/span>/);
});


test('RADE : WATERFALL réduit d’un tiers, PTT retiré et placeholder effacé', () => {
  assert.ok(!/id="radePtt"/.test(html));
  assert.ok(!/Message affiché sur FreeDV Reporter/.test(html));
  assert.match(css, /\.rade-spectra \{\n  display: grid;\n  grid-template-columns: 1fr 1fr;\n  grid-template-rows: 80px minmax\(78px, \.85fr\);/);
  assert.match(css, /\.rade-spectrum\[data-rade-spectrum="waterfall"\] \{ grid-column: 1 \/ -1; height: 80px; \}/);
  assert.match(css, /\.rade-spectrum\[data-rade-spectrum="waterfall"\] canvas \{ min-height: 0; \}/);
  // Cinq boutons restants, chacun extensible pour occuper la ligne.
  assert.match(css, /\.rade-actions \.btn \{ flex: 1 1 0;/);
});


test('Reconnexion : le mode DATA transitoire n’est pas restauré', () => {
  assert.match(app, /const DIGITAL_RETURN_KEY = 'shackcore\.digitalReturnCtx';/);
  assert.match(app, /rememberDigitalReturnContext\(state\.js8\.returnCtx\)/);
  assert.match(app, /rememberDigitalReturnContext\(state\.rade\.returnCtx\)/);
  assert.match(app, /forgetDigitalReturnContext\(\);/);
  assert.match(app, /restoreVoiceContext\(saved, \{ silent: true \}\)/);
  assert.match(app, /const base = nextDataMode\(mode\);/);
  assert.match(app, /maybeRestoreAfterReconnect\(state\.snapshot\)/);
});
