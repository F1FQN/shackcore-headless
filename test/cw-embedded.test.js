'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const app = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'styles.css'), 'utf8');

test('CW : fenêtre intégrée dans l’écran du poste', () => {
  // À l'ouverture, la fenêtre CW est déplacée dans #screen et le mode est
  // signalé par une classe dédiée ; le verrou de défilement de la modale
  // n'est pas appliqué.
  assert.match(app, /screen\.classList\.add\('cw-embedded'\)/);
  assert.match(app, /if \(overlay\.parentElement !== screen\) screen\.appendChild\(overlay\)/);
  assert.match(app, /document\.body\.classList\.remove\('cw-open'\);/);

  // À la fermeture, l'écran retrouve son contenu et la fenêtre retourne au
  // corps du document, prête pour une réouverture.
  assert.match(app, /screen\.classList\.remove\('cw-embedded'\)/);
  assert.match(app, /overlay\.parentElement !== document\.body\) document\.body\.appendChild\(overlay\)/);

  // Règles de confinement : la surcouche reste dans #screen et le panneau
  // défile à l'intérieur ; le contour de l'écran n'est pas retiré.
  assert.match(css, /\.screen\.cw-embedded > #cwOverlay:not\(\[hidden\]\)\s*\{/);
  assert.match(css, /\.screen\.cw-embedded > #cwOverlay \.cw-window\s*\{/);
  assert.match(css, /overflow-y:\s*auto;/);
  assert.doesNotMatch(css, /\.screen\.cw-embedded[^{]*\{[^}]*border:\s*none/);
  assert.match(css, /@media \(orientation: portrait\), \(max-aspect-ratio: 1\/1\) \{\s*\.screen\.cw-embedded \{ min-height: min\(78dvh, 820px\); \}/);
});
