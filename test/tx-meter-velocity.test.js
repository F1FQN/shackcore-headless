'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { HamlibRig } = require('../lib/hamlib-rig');
const { loadConfig } = require('../lib/config');

const root = path.join(__dirname, '..');
const rigSource = fs.readFileSync(path.join(root, 'lib/hamlib-rig.js'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');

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

function rigForTest() {
  const cfg = loadConfig();
  cfg.rig = { ...cfg.rig, mode: 'hamlib' };
  return new HamlibRig(cfg);
}

test('La lecture TX rapide interroge les trois mètres utiles sans le reste', async () => {
  const rig = rigForTest();
  rig.radio.ptt = true;
  rig.pollCount = 1;
  const seen = [];
  rig.request = async (cmd) => {
    seen.push(cmd);
    if (cmd === 't') return { ok: true, lines: ['1'] };
    return { ok: true, lines: ['0.42'] };
  };
  let painted = 0;
  rig._updateMeter = () => { painted += 1; };
  await rig._pollTxMeters();
  assert.deepEqual(seen, ['t', 'l RFPOWER_METER_WATTS', 'l SWR', 'l ALC']);
  assert.equal(rig.pollCoreOk, true);
  assert.equal(rig.radio.ptt, true);
  assert.equal(painted, 1);
});

test('La lecture TX rapide peut sauter les mètres quand le PTT est déjà retombé', async () => {
  const rig = rigForTest();
  rig.radio.ptt = true;
  rig.pollCount = 1;
  const seen = [];
  rig.request = async (cmd) => {
    seen.push(cmd);
    return { ok: true, lines: ['0'] };
  };
  let painted = 0;
  rig._updateMeter = () => { painted += 1; };
  await rig._pollTxMeters();
  assert.deepEqual(seen, ['t']);
  assert.equal(rig.radio.ptt, false);
  assert.equal(painted, 1);
});

test('La lecture TX rapide alterne COMP sans bloquer les trois mètres principaux', async () => {
  const rig = rigForTest();
  rig.radio.ptt = true;
  rig.pollCount = 0;
  const seen = [];
  rig.request = async (cmd) => {
    seen.push(cmd);
    if (cmd === 't') return { ok: true, lines: ['1'] };
    return { ok: true, lines: ['0.42'] };
  };
  rig._updateMeter = () => {};
  await rig._pollTxMeters();
  assert.deepEqual(seen, ['t', 'l RFPOWER_METER_WATTS', 'l SWR', 'l ALC', 'l COMP_METER']);
});

test('Le polling accélère pendant l’émission et les réglages attendent', () => {
  assert.match(rigSource, /const TX_METER_POLL_MS = 50;/);
  assert.match(rigSource, /if \(this\.radio\.ptt\) \{\s*\n\s*await this\._pollTxMeters\(\);/);
  assert.match(rigSource, /if \(!this\.radio\.ptt\) \{\s*\n\s*if \(this\.pollCount % 6 === 0\) await this\._pollRadioState\(\);/);
  assert.match(rigSource, /const target = tx \? TX_METER_POLL_MS : this\.pollInterval;/);
  assert.match(rigSource, /if \(on\) this\._wakeFastMeterPoll\(\);/);
  assert.match(rigSource, /this\.pollTimer = setTimeout\(this\._tick, 10\);/);
});

test('L’état SSE est émis à 20 Hz pendant l’émission, 10 Hz en réception', () => {
  assert.match(server, /const cadence = tx \? 50 : 100;/);
  assert.match(server, /now - stateJsonAt > \(tx \? 25 : 80\)/);
  assert.match(server, /const tx = !!manager\.pttActive;/);
  assert.match(server, /\}, 50\);/);
});

test('Les aiguilles TX attaquent et retombent beaucoup plus vite que le S-mètre RX', () => {
  const coeff = new Function(`${functionSource(app, 'meterBallisticCoefficient')}; return meterBallisticCoefficient;`)();
  const interval = new Function(`${functionSource(app, 'meterFrameInterval')}; return meterFrameInterval;`)();
  assert.equal(coeff(1, 0, true), 0.9);
  assert.equal(coeff(0, 1, true), 0.7);
  assert.equal(coeff(1, 0, false), 0.55);
  assert.equal(coeff(0, 1, false), 0.16);
  assert.equal(interval(true), 16);
  assert.equal(interval(false), 35);
  const animate = functionSource(app, 'animateMeter');
  assert.match(animate, /const txMeters = state\.vuPair === 2 \|\| state\.vuPair === 3;/);
  assert.match(animate, /meterBallisticCoefficient\(t, c, txMeters && i < 2\)/);
  assert.match(animate, /meterFrameInterval\(txMeters\)/);
});
