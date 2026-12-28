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

test('Le volume PC applique un gain de 3× (environ +9,5 dB)', () => {
  assert.match(app, /const PC_OUTPUT_GAIN = 3;/);
  const fn = new Function('clamp', 'PC_OUTPUT_GAIN', 'state', `${functionSource('pcOutputGain')}; return pcOutputGain();`)(
    (v, lo, hi) => Math.min(hi, Math.max(lo, v)), 3, { audio: { volume: 0.7 } }
  );
  assert.ok(Math.abs(fn - 2.1) < 1e-9);
  const max = new Function('clamp', 'PC_OUTPUT_GAIN', 'state', `${functionSource('pcOutputGain')}; return pcOutputGain();`)(
    (v, lo, hi) => Math.min(hi, Math.max(lo, v)), 3, { audio: { volume: 1 } }
  );
  assert.equal(max, 3);
  const silent = new Function('clamp', 'PC_OUTPUT_GAIN', 'state', `${functionSource('pcOutputGain')}; return pcOutputGain();`)(
    (v, lo, hi) => Math.min(hi, Math.max(lo, v)), 3, { audio: { volume: 0 } }
  );
  assert.equal(silent, 0);
});

test('Le gain triplé est utilisé sur tous les chemins de réception PC', () => {
  assert.match(app, /outputGainNode\.gain\.value = state\.audio\.monitor \? pcOutputGain\(\) : 0;/g);
  assert.match(app, /if \(a\.outputGainNode && a\.ctx\) \{\s*\n\s*const target = \(a\.monitor \|\| radeMonitor\) \? pcOutputGain\(\) : 0;/);
  assert.match(app, /if \(state\.rade\.rxGain && a\.ctx\) \{\s*\n\s*const target = radeMonitor \? 0 : pcOutputGain\(\);/);
  assert.match(app, /rade\.rxGain\.gain\.value = pcOutputGain\(\);/);
  assert.match(app, /rx\.outputGainNode\.gain\.setTargetAtTime\(pcOutputGain\(\), rx\.ctx\.currentTime, 0\.02\);/);
  assert.match(app, /rade\.rxGain\.gain\.setTargetAtTime\(pcOutputGain\(\), rx\.ctx\?\.currentTime \|\| 0, 0\.02\);/);
  // Le volume TX ne doit pas être concerné par ce gain d'écoute.
  assert.match(app, /const target = a\.active && a\.gateOpen \? a\.volume : 0;/);
});
