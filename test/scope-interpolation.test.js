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

test('Le mode Fluide est le défaut et la moyenne par défaut est supprimée', () => {
  assert.equal(DEFAULTS.scope.displayMode, 'FLUID');
  assert.equal(DEFAULTS.scope.avg, 0);
  const config = loadConfig();
  assert.ok(['FLUID', 'BRUT'].includes(config.scope.displayMode));
  assert.match(server, /displayMode: String\(s\.displayMode \|\| 'FLUID'\)\.toUpperCase\(\) === 'BRUT' \? 'BRUT' : 'FLUID'/);
  assert.match(app, /S\.scope\.displayMode \|\| 'FLUID'/);
});

test('L’interpolation calcule une image intermédiaire entre deux trames', () => {
  const state = { snapshot: { scope: { displayMode: 'FLUID' } }, scope: {} };
  const fakePerformance = { now: () => 1100 };
  const fn = new Function(
    'state', 'performance', 'clamp',
    `${functionSource('scopeDisplayMode')}\n${functionSource('scopeDrawBins')}\nreturn scopeDrawBins;`,
  )(
    state,
    fakePerformance,
    (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
  );
  const sc = {
    avgBins: [10, 30],
    interpFrom: [0, 10],
    interpTo: [10, 30],
    interpStart: 1000,
    interpDuration: 200,
    interpActive: true,
    interpBins: null,
  };
  state.scope = sc;
  assert.deepEqual(fn(sc, state.snapshot), [5, 20]);
  fakePerformance.now = () => 1200;
  assert.deepEqual(fn(sc, state.snapshot), [10, 30]);
});

test('Le mode Brut et l’absence d’interpolation renvoient la trame courante', () => {
  const state = { snapshot: { scope: { displayMode: 'BRUT' } }, scope: {} };
  let now = 1100;
  const fn = new Function(
    'state', 'performance', 'clamp',
    `${functionSource('scopeDisplayMode')}\n${functionSource('scopeDrawBins')}\nreturn scopeDrawBins;`,
  )(state, { now: () => now }, (v, lo, hi) => Math.min(hi, Math.max(lo, v)));
  const sc = { avgBins: [3, 4], interpFrom: [0, 0], interpTo: [9, 9], interpStart: 1000, interpDuration: 200, interpActive: true, interpBins: null };
  state.scope = sc;
  assert.deepEqual(fn(sc, state.snapshot), [3, 4]);
  state.snapshot.scope.displayMode = 'FLUID';
  sc.interpActive = false;
  assert.deepEqual(fn(sc, state.snapshot), [3, 4]);
});

test('Le mode Fluide ignore la moyenne temporelle et prépare l’interpolation', () => {
  assert.match(app, /const fluid = scopeDisplayMode\(S\) === 'FLUID';/);
  assert.match(app, /const avg = fluid \? 0 : Number\(S\.scope\.avg\) \|\| 0;/);
  assert.match(app, /if \(fluid && previousDraw\) \{/);
  assert.match(app, /sc\.interpDuration = clamp\(Math\.round\(\(packetDelta > 0 \? packetDelta : 240\) \* 0\.35\), 60, 140\);/);
  assert.match(app, /scopeDrawBins\(sc, S\)\.slice\(\)/);
});

test('Le canvas passe à 30 i/s pendant l’interpolation et garde 10 i/s en Brut', () => {
  assert.match(app, /const fluid = !threeD && scopeDisplayMode\(state\.snapshot\) === 'FLUID';/);
  assert.match(app, /if \(!fluid\) sc\.interpActive = false;/);
  assert.match(app, /const minDrawMs = fluid \? 16 : 90;/);
  assert.match(app, /if \(sc\.interpActive && ts >= sc\.interpStart \+ sc\.interpDuration\)/);
  assert.match(app, /sc\.dirty \|\| \(fluid && sc\.interpActive\)/);
});

test('Le réglage Fluide/Brut est dans SCOPE et la moyenne est désactivée en Fluide', () => {
  assert.match(html, /id="scDisplay"/);
  assert.match(html, /<option value="FLUID">Fluide<\/option>/);
  assert.match(html, /<option value="BRUT">Brut<\/option>/);
  assert.match(html, /Moyenne trace \(Brut\)/);
  assert.match(app, /bindSelect\('scDisplay', \(v\) => \{ state\.scope\.interpActive = false; cmd\('setScope', \{ displayMode: v \}\); \}\);/);
  assert.match(app, /avgSel\.disabled = \(S\.scope\.displayMode \|\| 'FLUID'\) === 'FLUID';/);
});

test('Le serveur mémorise le mode d’affichage et Hamlib l’expose', async () => {
  assert.match(server, /if \(payload\.displayMode !== undefined\)/);
  assert.match(server, /config\.scope\.displayMode = displayMode;/);
  const rig = new HamlibRig(loadConfig());
  rig.connected = true;
  const cmds = [];
  rig.setCmd = async (cmd) => { cmds.push(cmd); return { ok: true }; };
  assert.equal(rig.scope.displayMode, loadConfig().scope.displayMode);
  await rig.setScope({ displayMode: 'BRUT' });
  assert.equal(rig.scope.displayMode, 'BRUT');
  await rig.setScope({ displayMode: 'FLUID' });
  assert.equal(rig.scope.displayMode, 'FLUID');
});


test('Une commande de fréquence ne déplace plus le centre du scope réel en FIX', async () => {
  const rig = new HamlibRig(loadConfig());
  rig.connected = true;
  rig.scope.trueData = true;
  rig.scope.center = 7_100_000;
  rig.radio.freqA = 7_167_100;
  rig.radio.vfo = 'A';
  rig.setCmd = async () => ({ ok: true });
  await rig.setFreq(7_170_000, { autoSideband: false });
  assert.equal(rig.scope.center, 7_100_000);
  assert.equal(rig.radio.freqA, 7_170_000);
  rig.scope.trueData = false;
  await rig.setFreq(7_180_000, { autoSideband: false });
  assert.equal(rig.scope.center, 7_180_000);
});
