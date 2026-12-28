'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');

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

test('sidebandOfMode reconnaît les modes DATA PKTUSB/PKTLSB', () => {
  const fn = new Function(`${functionSource('sidebandOfMode')}; return sidebandOfMode;`)();
  assert.equal(fn('USB'), 'USB');
  assert.equal(fn('LSB'), 'LSB');
  assert.equal(fn('PKTUSB'), 'USB');
  assert.equal(fn('PKTLSB'), 'LSB');
  assert.equal(fn('AM-D'), '');
});

test('AUTO et AFC RTTY ne s’arrêtent plus à cause du mode PKTUSB/PKTLSB', () => {
  const tick = functionSource('rttyAutoTick');
  assert.match(tick, /!S \|\| !state\.rtty\.open \|\| !sidebandOfMode\(S\.radio\.mode\)/);
  assert.doesNotMatch(tick, /\['USB', 'LSB'\]\.includes/);
});

test('Le calage à l’ouverture et le décodage local RTTY acceptent aussi les modes DATA', () => {
  const align = functionSource('modeOpenAlignActive');
  assert.match(align, /if \(mode === 'RTTY'\) return !!state\.rtty\.open && !!sidebandOfMode\(m\);/);
  const tap = app.slice(app.indexOf('tap.port.onmessage'), app.indexOf('tap.port.postMessage'));
  assert.match(tap, /state\.rtty\.open && !state\.rtty\.serverRx && state\.rtty\.decoder\s*\n\s*&& !!sidebandOfMode\(S\.radio\.mode\)/);
});

test('rttyAutoTick reste actif en PKTUSB mais s’arrête dans un mode non compatible', async () => {
  const source = `${functionSource('sidebandOfMode')}\nasync ${functionSource('rttyAutoTick')}`;
  let stopped = 0;
  let updates = 0;
  const state = {
    snapshot: { radio: { mode: 'PKTUSB', freq: 11_175_000 } },
    rtty: {
      open: true,
      auto: { active: true, continuous: false, busy: false, lastSignalAt: Date.now() },
      tx: { active: false },
      lastTune: null,
    },
  };
  const tick = new Function(
    'state', 'stopRttyAuto', 'updateRttyTune', 'updateRttyAutoUi', 'setAutoTuneFrequency',
    'clamp', 'performance', 'Date',
    `${source}\nreturn rttyAutoTick;`,
  )(
    state,
    () => { stopped += 1; },
    () => { updates += 1; },
    () => {},
    async () => ({ ok: true }),
    (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
    performance,
    Date,
  );
  await tick();
  assert.equal(stopped, 0);
  assert.equal(updates, 1);
  state.snapshot.radio.mode = 'AM';
  await tick();
  assert.equal(stopped, 1);
});
