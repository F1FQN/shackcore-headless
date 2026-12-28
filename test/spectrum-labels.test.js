'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');

function source(name) {
  const start = app.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} introuvable`);
  let paren = 0;
  let body = -1;
  for (let i = app.indexOf('(', start); i < app.length; i++) {
    if (app[i] === '(') paren += 1;
    else if (app[i] === ')') {
      paren -= 1;
      if (paren === 0) { body = app.indexOf('{', i); break; }
    }
  }
  let depth = 0;
  for (let i = body; i < app.length; i++) {
    if (app[i] === '{') depth += 1;
    else if (app[i] === '}') {
      depth -= 1;
      if (depth === 0) return app.slice(start, i + 1);
    }
  }
  throw new Error(`${name} incomplet`);
}

test('graduations des spectres secondaires reprises du spectre principal', () => {
  const rail = source('drawSpectrumRail');
  assert.match(rail, /#ffb03a/);
  assert.match(rail, /strokeText\(label/);
  assert.match(rail, /fit/);
  const main = source('drawScope');
  assert.match(main, /drawSpectrumRail\(ctx/);
  const shared = source('drawSharedScope');
  assert.match(shared, /drawSpectrumRail\(ctx, W, specH, center, span, topDbm, bottomDbm, \{ fit: true \}\)/);
  assert.ok(shared.indexOf('ctx.drawImage(sc.wf') < shared.indexOf('drawSpectrumRail(ctx'), 'libellés après le waterfall');
  assert.match(shared, /rgba\(255, 176, 58, \.28\)/);
});

test('RADE : axes de fréquence et de niveau lisibles', () => {
  const rade = source('drawRadeSpectrumFrame');
  assert.match(rade, /const drawRadeAxes = \(\) =>/);
  assert.match(rade, /g\.strokeText\(label/);
  assert.match(rade, /#ffb03a/);
  assert.ok(rade.lastIndexOf('drawRadeAxes();') > rade.indexOf('g.shadowBlur = 0;'), 'axes après la trace');
  const waterfall = source('drawRadeWaterfallFrame');
  assert.match(waterfall, /strokeText\(label/);
  assert.match(waterfall, /#ffb03a/);
});

test('hauteurs des spectres numériques suffisantes pour les graduations', () => {
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.cw-spectrum-card \{ flex-basis: 220px; \}/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.js8-window \.cw-spectrum-card \{ flex-basis: 220px; \}/);
  assert.match(css, /\.sstv-window \.cw-spectrum-card \{ flex-basis: 220px; \}/);
  assert.match(css, /\.rade-spectrum canvas \{[\s\S]*?min-height: 80px;/);
});


test('CW/RTTY : la hauteur de carte tient compte de la jauge d’accord', () => {
  assert.match(css, /\.screen\.mode-embedded > #cwOverlay \.cw-spectrum-card,\n\.screen\.mode-embedded > #rttyOverlay \.cw-spectrum-card \{ flex-basis: 330px; \}/);
});
