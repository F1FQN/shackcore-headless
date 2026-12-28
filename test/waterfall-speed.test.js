'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DEFAULTS, loadConfig } = require('../lib/config');
const { HamlibRig } = require('../lib/hamlib-rig');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

function functionSource(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} introuvable`);
  let paren = 0;
  let body = -1;
  for (let i = source.indexOf('(', start); i < source.length; i++) {
    if (source[i] === '(') paren += 1;
    else if (source[i] === ')') {
      paren -= 1;
      if (paren === 0) { body = source.indexOf('{', i); break; }
    }
  }
  let depth = 0;
  for (let i = body; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`${name} incomplet`);
}

test('Le réglage waterfall est borné à 1–8 et vaut 6 par défaut', () => {
  assert.equal(DEFAULTS.scope.waterfallSpeed, 6);
  const helperFor = (snapshot) => new Function(
    'clamp', 'WATERFALL_SCROLL_MIN', 'WATERFALL_SCROLL_MAX', 'WATERFALL_SCROLL_DEFAULT', 'state',
    `${functionSource(app, 'waterfallScrollRows')}; return waterfallScrollRows(state.snapshot);`
  )((v, lo, hi) => Math.min(hi, Math.max(lo, v)), 1, 8, 6, { snapshot });
  assert.equal(helperFor({ scope: { waterfallSpeed: 1 } }), 1);
  assert.equal(helperFor({ scope: { waterfallSpeed: 6 } }), 6);
  assert.equal(helperFor({ scope: { waterfallSpeed: 8 } }), 8);
  assert.equal(helperFor({ scope: { waterfallSpeed: 99 } }), 8);
  assert.equal(helperFor({ scope: { waterfallSpeed: -3 } }), 1);
  assert.equal(helperFor({}), 6);
  assert.match(app, /const WATERFALL_SCROLL_DEFAULT = 6;/);
});

test('Le waterfall principal et RADE utilisent le réglage 1–8', () => {
  const main = app.slice(app.indexOf('function pushWaterfall'), app.indexOf('function drawScope'));
  assert.match(main, /const step = Math\.min\(h, waterfallScrollRows\(S\)\);/);
  assert.match(main, /sc\.wfCtx\.drawImage\(wf, 0, 0, wf\.width, h - step, 0, step, wf\.width, h - step\);/);
  assert.match(main, /for \(let y = 0; y < step; y\+\+\) sc\.wfCtx\.putImageData\(makeRow\(1\.2\), 0, y\);/);
  assert.doesNotMatch(main, /h - 1, 0, 1, wf\.width, h - 1/);
  const rade = app.slice(app.indexOf('function drawRadeWaterfallFrame'), app.indexOf('function drawRadeMicEnvelope'));
  assert.match(rade, /const scrollRows = Math\.min\(tap\.wfH, waterfallScrollRows\(\)\);/);
  assert.match(rade, /tap\.wfCtx\.drawImage\(tap\.wf, 0, 0, tap\.wfW, tap\.wfH - scrollRows, 0, scrollRows, tap\.wfW, tap\.wfH - scrollRows\);/);
  assert.match(rade, /for \(let y = 0; y < scrollRows; y\+\+\) tap\.wfCtx\.putImageData\(row, 0, y\);/);
  assert.doesNotMatch(rade, /tap\.wfH - 1, 0, 1/);
});

test('Le menu SCOPE expose les huit vitesses avec 6 sélectionné', () => {
  assert.match(html, /Vitesse waterfall/);
  assert.match(html, /<select id="scWaterfall">/);
  for (let i = 1; i <= 8; i++) assert.match(html, new RegExp(`<option value="${i}"`));
  assert.match(html, /<option value="6" selected>6×<\/option>/);
  assert.match(app, /bindSelect\('scWaterfall', \(v\) => cmd\('setScope', \{ waterfallSpeed: Number\(v\) \}\)\);/);
  assert.match(app, /setVal\('scWaterfall', String\(S\.scope\.waterfallSpeed \?\? 6\)\);/);
  assert.match(app, /waterfallSpeed: Number\(\$\('#scWaterfall'\)\?\.value \|\| 6\),/);
});

test('Le serveur et les moteurs conservent le réglage dans le scope', async () => {
  assert.match(server, /waterfallSpeed: clamp\(Math\.trunc\(Number\(s\.waterfallSpeed\) \|\| 6\), 1, 8\)/);
  const cfg = loadConfig();
  const rig = new HamlibRig(cfg);
  await rig.setScope({ waterfallSpeed: 8 });
  assert.equal(rig.scope.waterfallSpeed, 8);
  await rig.setScope({ waterfallSpeed: 0 });
  assert.equal(rig.scope.waterfallSpeed, 6);
  await rig.setScope({ waterfallSpeed: 99 });
  assert.equal(rig.scope.waterfallSpeed, 8);
});
