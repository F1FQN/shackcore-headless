'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DEFAULTS } = require('../lib/config');
const { HamlibRig } = require('../lib/hamlib-rig');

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

test('Le spectre 3D est une option SCOPE désactivée par défaut', () => {
  assert.equal(DEFAULTS.scope.spectrum3d, false);
  assert.match(html, /id="sc3d"/);
  assert.match(html, /Spectre 3D \(3DSS\)/);
  assert.match(app, /\$\('#sc3d'\)\?\.addEventListener\('change'/);
  assert.match(app, /spectrum3d: e\.target\.checked/);
  assert.match(app, /const three = \$\('#sc3d'\); if \(three\) three\.checked = !!S\.scope\.spectrum3d;/);
  assert.match(server, /spectrum3d: s\.spectrum3d === true/);
  assert.match(server, /if \(payload\.spectrum3d !== undefined\)/);
});

test('L’historique 3D conserve les dernières trames du waterfall', () => {
  const helper = new Function(
    'state', 'SCOPE_3D_ROWS',
    `${functionSource('pushWaterfallHistory')}; return pushWaterfallHistory;`,
  )({ scope: { wfHistory: [] } }, 40);
  for (let i = 0; i < 50; i++) helper([i, i + 1]);
  const sc = { scope: { wfHistory: [] } };
  const push = new Function(
    'state', 'SCOPE_3D_ROWS',
    `${functionSource('pushWaterfallHistory')}; return pushWaterfallHistory;`,
  )(sc, 40);
  for (let i = 0; i < 50; i++) push([i, i + 1]);
  assert.equal(sc.scope.wfHistory.length, 40);
  assert.deepEqual(sc.scope.wfHistory[0], [10, 11]);
  assert.deepEqual(sc.scope.wfHistory.at(-1), [49, 50]);
  assert.match(app, /pushWaterfallHistory\(sc\.wfAvgBins\)/);
  assert.match(app, /sc\.wfHistory = \[\];/);
});

test('Le rendu 3D utilise la palette active et l’historique du waterfall', () => {
  assert.match(app, /if \(S\.scope\.spectrum3d\) \{\s*\n\s*drawSpectrum3D\(ctx, sc, S, W, specH, center, span, topDbm, bottomDbm\);\s*\n\s*drawScopeWaterfall\(ctx, sc, W, waterTop, waterH\);\s*\n\s*drawScopeCursor3D\(ctx, S, W, H, waterTop, center, span\);/);
  assert.match(app, /const rows = Array\.isArray\(sc\.wfHistory\) \? sc\.wfHistory : \[\];/);
  assert.match(app, /const map = sc\.colorMap;/);
  assert.match(app, /const raw = clamp\(\(max - bottomDbm\) \/ range, 0, 1\);/);
  assert.match(app, /heights\[c\] = waterfallContrast\(raw\);/);
  assert.match(app, /const t = \(levels\[r\]\[c\] \+ levels\[r\]\[c \+ 1\] \+ levels\[r \+ 1\]\[c\] \+ levels\[r \+ 1\]\[c \+ 1\]\) \/ 4;/);
  assert.match(app, /Même mapping colorimétrique que le waterfall 2D/);
  const loop = app.slice(app.indexOf('function loop('), app.indexOf('// Scope et waterfall'));
  assert.match(app, /const threeD = state\.snapshot\?\.scope\?\.spectrum3d === true;/);
  assert.match(app, /const fluid = !threeD && scopeDisplayMode\(state\.snapshot\) === 'FLUID';/);
});

test('Le rendu 3D s’exécute et trace des polygones colorés', () => {
  let fills = 0;
  const styles = [];
  const ctx = {
    imageSmoothingEnabled: false,
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, fillText() {}, strokeText() {}, strokeRect() {}, clearRect() {}, fillRect() {},
    fill() { fills += 1; styles.push(this.fillStyle); },
  };
  const sc = {
    colorMap: new Uint8ClampedArray(768).fill(200),
    wfHistory: [
      [-80, -80, -20, -75, -70, -80, -80, -80],
      [-78, -78, -40, -70, -60, -80, -80, -80],
      [-76, -76, -50, -65, -55, -80, -80, -80],
    ],
  };
  const draw = new Function(
    'buildColorMap', 'SCOPE_3D_COLS', 'clamp', 'waterfallContrast', 'state',
    `${functionSource('drawSpectrum3D')}; return drawSpectrum3D;`,
  )(() => {}, 96, (v, lo, hi) => Math.min(hi, Math.max(lo, v)), (t) => t, {});
  draw(ctx, sc, { scope: { trueData: true }, radio: { ptt: false } }, 900, 600, 7_100_000, 200_000, 0, -80);
  assert.ok(fills > 100, `polygones insuffisants : ${fills}`);
  assert.ok(styles.some((s) => /^rgb\(/.test(s)));
});

test('Hamlib expose et mémorise l’option spectre 3D', async () => {
  const { loadConfig } = require('../lib/config');
  const rig = new HamlibRig(loadConfig());
  assert.equal(rig.scope.spectrum3d, false);
  await rig.setScope({ spectrum3d: true });
  assert.equal(rig.scope.spectrum3d, true);
  await rig.setScope({ spectrum3d: false });
  assert.equal(rig.scope.spectrum3d, false);
});


test('Les graduations, la grille fuyante et le curseur 3D sont renforcés', () => {
  assert.match(app, /rgba\(255, 188, 80, \.38\)/);
  assert.match(app, /rgba\(255, 205, 115, \.20\)/);
  assert.match(app, /ctx\.font = 'bold 9px "DejaVu Sans Mono", monospace';\n    ctx\.fillStyle = '#ffb03a';/);
  assert.match(app, /ctx\.strokeText\(text, x, H - 1\);/);
  assert.match(app, /const labelBand = 10;/);
  assert.match(app, /const plotH = Math\.max\(20, H - labelBand\);/);
  assert.match(app, /const frontY = plotH \* 0\.99;/);
  assert.match(app, /rgba\(70, 220, 255, \.055\)/);
  assert.match(app, /ctx\.setLineDash\(\[4, 3\]\);/);
  assert.match(app, /ctx\.strokeStyle = 'rgba\(255, 195, 85, \.82\)';/);
  assert.match(app, /ctx\.lineWidth = 1\.2;/);
  assert.match(app, /function drawScopeCursor3D/);
});
