'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

function functionSource(name) {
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

test('Le buffer waterfall suit la résolution d’affichage et le DPR', () => {
  assert.match(app, /sc\.wfW = Math\.max\(512, Math\.round\(sc\.w \* dpr\)\);/);
  assert.match(app, /sc\.wf\.height = Math\.max\(20, Math\.round\(sc\.waterH \* dpr\)\);/);
  assert.match(app, /const step = Math\.min\(h, Math\.max\(1, Math\.round\(waterfallScrollRows\(S\) \* \(sc\.dpr \|\| 1\)\)\)\);/);
});

test('Les lignes du waterfall interpolent entre les bins', () => {
  assert.match(app, /const last = bins\.length - 1;/);
  assert.match(app, /const pos = wf\.width > 1 \? \(x \/ \(wf\.width - 1\)\) \* last : 0;/);
  assert.match(app, /const i0 = Math\.min\(last, Math\.floor\(pos\)\);/);
  assert.match(app, /const i1 = Math\.min\(last, i0 \+ 1\);/);
  assert.match(app, /const frac = pos - i0;/);
  assert.match(app, /let dbm = bins\[i0\] \+ \(bins\[i1\] - bins\[i0\]\) \* frac;/);
});

test('Le waterfall est lissé par bilinéaire, mais pas la trace', () => {
  const fn = new Function(`${functionSource('drawWaterfallBitmap')}; return drawWaterfallBitmap;`)();
  let enabledAtDraw = null;
  const ctx = {
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
    drawImage() { enabledAtDraw = this.imageSmoothingEnabled; },
  };
  const sc = { wf: { width: 100, height: 50 } };
  assert.equal(fn(ctx, sc, 900, 200, 120), true);
  assert.equal(enabledAtDraw, true);
  assert.equal(ctx.imageSmoothingEnabled, false);
  assert.equal((app.match(/\n      drawWaterfallBitmap\(ctx, sc, W, waterTop, waterH\);/g) || []).length, 1);
  assert.match(app, /function drawScopeWaterfall\(ctx, sc, W, waterTop, waterH\)/);
  assert.match(app, /ctx\.imageSmoothingEnabled = true;/);
});

test('La moyenne dédiée au waterfall vaut ×4 par défaut et reste séparée de la trace', () => {
  const { DEFAULTS } = require('../lib/config');
  assert.equal(DEFAULTS.scope.waterfallAvg, 4);
  assert.match(html, /id="scWfAvg"/);
  assert.match(html, /<option value="4" selected>×4<\/option>/);
  assert.match(html, /Moyenne waterfall/);
  assert.match(app, /bindSelect\('scWfAvg', \(v\) => cmd\('setScope', \{ waterfallAvg: Number\(v\) \}\)\);/);
  assert.match(app, /setVal\('scWfAvg', String\(S\.scope\.waterfallAvg \?\? 4\)\);/);
  assert.match(app, /const wfAvg = \[0, 2, 4, 8\]\.includes\(Number\(S\.scope\.waterfallAvg\)\)/);
  assert.match(app, /pushWaterfall\(sc\.wfAvgBins, S\)/);
  assert.match(app, /sc\.wfAvgBins = bins\.slice\(\)/);
});

test('La moyenne waterfall est mémorisée et exposée par Hamlib', async () => {
  const { loadConfig } = require('../lib/config');
  const { HamlibRig } = require('../lib/hamlib-rig');
  const rig = new HamlibRig(loadConfig());
  assert.ok([0, 2, 4, 8].includes(rig.scope.waterfallAvg));
  await rig.setScope({ waterfallAvg: 8 });
  assert.equal(rig.scope.waterfallAvg, 8);
  await rig.setScope({ waterfallAvg: 0 });
  assert.equal(rig.scope.waterfallAvg, 0);
  await rig.setScope({ waterfallAvg: 3 });
  assert.equal(rig.scope.waterfallAvg, 4);
  assert.match(server, /waterfallAvg: \[0, 2, 4, 8\]\.includes\(Number\(s\.waterfallAvg\)\)/);
  assert.match(server, /if \(payload\.waterfallAvg !== undefined\)/);
  assert.match(server, /config\.scope\.waterfallAvg = waterfallAvg;/);
});
