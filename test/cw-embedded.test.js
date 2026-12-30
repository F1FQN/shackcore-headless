'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const app = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'styles.css'), 'utf8');
const index = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');

test('CW : interface intégrée à l’écran principal', () => {
  // Le conteneur CW vit dans l'écran du poste, avec le scope d'origine, les
  // touches d'écran, les contrôles et les panneaux de décodage/émission.
  assert.match(index, /<div class="cw-integrated" id="cwIntegrated"[^>]*hidden>/);
  for (const id of ['cwIntScopeSlot', 'cwIntSoftkeysSlot', 'cwIntControls', 'cwIntWork', 'cwBarS', 'cwBarPO', 'cwBarALC']) {
    assert.match(index, new RegExp(`id="${id}"`), id);
  }

  // Ouverture : le scope quitte .screen-main pour le bac intégré, les touches
  // d'écran et les colonnes CW suivent ; le mode est signalé par une classe.
  assert.match(app, /#cwIntScopeSlot'\)\?\.appendChild\(scope\)/);
  assert.match(app, /#cwIntSoftkeysSlot'\)\?\.appendChild\(softkeys\)/);
  assert.match(app, /#cwIntWork'\)\?\.appendChild\(columns\)/);
  assert.match(app, /screen\.classList\.add\('cw-integrated'\)/);
  assert.match(app, /screen\?\.classList\.remove\('cw-integrated'\)/);

  // La fenêtre CW dédiée n'est plus utilisée : pas de déplacement de
  // #cwOverlay dans #screen, pas de libération de surcouche à la fermeture.
  const openStart = app.indexOf('function openCwWindow()');
  const closeStart = app.indexOf('function closeCwWindow(', openStart);
  const openBlock = app.slice(openStart, closeStart);
  const closeBlock = app.slice(closeStart, app.indexOf('function syncCwWindow(', closeStart));
  assert.match(openBlock, /enterCwIntegrated\(\)/);
  assert.doesNotMatch(openBlock, /embedModeOverlay\(overlay\)/);
  assert.match(closeBlock, /leaveCwIntegrated\(\)/);
  assert.doesNotMatch(closeBlock, /releaseModeOverlay\(overlay\)/);
  assert.match(openBlock, /overlay\.hidden = true;/);
  assert.match(openBlock, /if \(state\.cw\.open\) return;/);

  // Le scope d'origine est conservé mais ses graduations sont allégées ; la
  // fenêtre dédiée et son second spectrographe ne sont plus affichés.
  assert.match(app, /thinLabels/);
  assert.match(app, /renderCwIntegratedMeters/);
  assert.doesNotMatch(openBlock, /overlay\.hidden = false/);

  // Mise en page et bargraphes S-mètre / PO / ALC.
  assert.match(css, /\.screen\.cw-integrated \.screen-main \{ display: none; \}/);
  assert.match(css, /\.screen\.cw-integrated \.scope-hud-top/);
  assert.match(css, /\.cw-int-bars/);
  assert.match(css, /\.cw-int-bar-row/);
});
