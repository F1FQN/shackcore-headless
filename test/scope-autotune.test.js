'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');

function extractFindScopePeak() {
  const start = app.indexOf('function findScopePeak(');
  assert.ok(start >= 0, 'findScopePeak doit exister');
  let depth = 0;
  let end = -1;
  for (let i = app.indexOf('{', start); i < app.length; i++) {
    if (app[i] === '{') depth += 1;
    else if (app[i] === '}') {
      depth -= 1;
      if (depth === 0) { end = i + 1; break; }
    }
  }
  assert.ok(end > start, 'findScopePeak doit être complète');
  const source = app.slice(start, end);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  return new Function('clamp', `${source}\nreturn findScopePeak;`)(clamp);
}

function spectrum({ current, peaks, center = 14_060_000, span = 100_000, noise = -80 }) {
  const n = 475;
  const binHz = span / (n - 1);
  const centerIdx = (n - 1) / 2;
  const bins = new Array(n).fill(noise);
  for (const p of peaks) {
    const idx = Math.round((p.freq - center) / binHz + centerIdx);
    bins[idx - 1] = Math.max(bins[idx - 1], p.db - 6);
    bins[idx] = Math.max(bins[idx], p.db);
    bins[idx + 1] = Math.max(bins[idx + 1], p.db - 6);
  }
  return {
    scope: { trueData: true, stale: false, center, span, bins },
    radio: { freq: current },
  };
}

test('AUTO TUNE privilégie la porteuse la plus proche du VFO', () => {
  const find = extractFindScopePeak();
  const state = spectrum({
    current: 14_060_000,
    peaks: [
      { freq: 14_060_000, db: -74 },
      { freq: 14_068_000, db: -60 },
    ],
  });
  const peak = find(state, 10_000);
  assert.ok(peak);
  assert.equal(peak.freq, 14_060_000);
  assert.equal(peak.peak, -74);
});

test('AUTO TUNE accepte une porteuse CW faible à +6 dB du bruit médian', () => {
  const find = extractFindScopePeak();
  const state = spectrum({
    current: 14_060_400,
    peaks: [
      { freq: 14_060_000, db: -74 },
      { freq: 14_068_000, db: -60 },
    ],
  });
  const peak = find(state, 10_000);
  assert.ok(peak, 'la porteuse à 6 dB doit être reconnue');
  assert.equal(peak.freq, 14_060_000);
});

test('AUTO TUNE retombe sur la porteuse forte si elle seule est présente', () => {
  const find = extractFindScopePeak();
  const state = spectrum({
    current: 14_060_000,
    peaks: [{ freq: 14_068_000, db: -60 }],
  });
  const peak = find(state, 10_000);
  assert.ok(peak);
  assert.ok(Math.abs(peak.freq - 14_068_000) < 50, 'fréquence interpolée autour du pic');
});

test('AUTO TUNE ne déclenche pas sur le seul bruit', () => {
  const find = extractFindScopePeak();
  assert.equal(find(spectrum({ current: 14_060_000, peaks: [] }), 10_000), null);
});

test('AUTO TUNE ne change pas la bande latérale', () => {
  const start = app.indexOf('async function setAutoTuneFrequency(');
  assert.ok(start >= 0);
  const end = app.indexOf('\n  }', start);
  const source = app.slice(start, end);
  assert.match(source, /autoSideband:\s*false/);
});

function extractFunction(name) {
  const start = app.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} doit exister`);
  let depth = 0;
  let end = -1;
  for (let i = app.indexOf('{', start); i < app.length; i++) {
    if (app[i] === '{') depth += 1;
    else if (app[i] === '}') {
      depth -= 1;
      if (depth === 0) { end = i + 1; break; }
    }
  }
  assert.ok(end > start, `${name} doit être complète`);
  return app.slice(start, end);
}

function loadCwSyncHelper() {
  const source = [
    extractFunction('findScopePeak'),
    extractFunction('isCwMode'),
    extractFunction('cwSyncReturnTarget'),
  ].join('\n');
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  return new Function('clamp', `${source}\nreturn cwSyncReturnTarget;`)(clamp);
}

test('Le décalage SSB→CW est compensé si le VFO était sur la porteuse', () => {
  const helper = loadCwSyncHelper();
  const state = spectrum({
    current: 14_059_400,
    peaks: [{ freq: 14_060_000, db: -60 }],
  });
  state.radio.mode = 'CW';
  const target = helper(14_060_000, state);
  assert.ok(target);
  assert.ok(Math.abs(target - 14_060_000) < 50);
});

test('Un accord SSB volontairement décalé n’est pas ramené sur la porteuse', () => {
  const helper = loadCwSyncHelper();
  const state = spectrum({
    current: 14_060_000,
    peaks: [{ freq: 14_060_000, db: -60 }],
  });
  state.radio.mode = 'CW';
  assert.equal(helper(14_060_600, state), null);
});

test('Aucune compensation sans décalage de mode', () => {
  const helper = loadCwSyncHelper();
  const state = spectrum({
    current: 14_060_000,
    peaks: [{ freq: 14_060_000, db: -60 }],
  });
  state.radio.mode = 'CW';
  assert.equal(helper(14_060_000, state), null);
});

test('La compensation ne s’applique qu’en mode CW', () => {
  const helper = loadCwSyncHelper();
  const state = spectrum({
    current: 14_059_400,
    peaks: [{ freq: 14_060_000, db: -60 }],
  });
  state.radio.mode = 'LSB';
  assert.equal(helper(14_060_000, state), null);
});

test('Le chemin CW arme et consomme la compensation de décalage', () => {
  assert.match(app, /state\.cw\.syncGuard\s*=\s*\{ preFreq/);
  assert.match(app, /maybeRestoreCwSyncShift\(S\)/);
});

test('Le décalage inverse USB→CW est aussi compensé', () => {
  const helper = loadCwSyncHelper();
  const state = spectrum({
    current: 14_060_600,
    peaks: [{ freq: 14_060_000, db: -60 }],
  });
  state.radio.mode = 'CW';
  const target = helper(14_060_000, state);
  assert.ok(target);
  assert.ok(Math.abs(target - 14_060_000) < 50);
});

test('Un décalage trop important n’est pas interprété comme le pitch CW', () => {
  const helper = loadCwSyncHelper();
  const state = spectrum({
    current: 14_063_000,
    peaks: [{ freq: 14_060_000, db: -60 }],
  });
  state.radio.mode = 'CW';
  assert.equal(helper(14_060_000, state), null);
});
