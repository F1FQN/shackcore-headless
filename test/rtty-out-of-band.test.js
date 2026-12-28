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

test('La détection « bande radioamateur » distingue une fréquence hors bande', () => {
  const limitsMatch = app.match(/const BAND_LIMITS = (\{[\s\S]*?\n  \});/);
  assert.ok(limitsMatch, 'BAND_LIMITS introuvable');
  const limits = new Function(`return ${limitsMatch[1]}`)();
  const fn = new Function('BAND_LIMITS', `${functionSource('amateurBandForFrequency')}; return amateurBandForFrequency;`)(limits);
  assert.equal(fn(14_200_000), '20m');
  assert.equal(fn(14_500_000), '');
  assert.equal(fn(11_175_000), '');
  assert.equal(fn(5_360_000), '60m');
  assert.equal(fn(1_900_000), '160m');
  assert.equal(fn(1_700_000), '');
});

test('RTTY hors bande conserve la fréquence et ne lance pas le calage automatique', () => {
  const open = app.slice(app.indexOf('async function openRttyWindow'), app.indexOf('function closeRttyWindow'));
  assert.match(open, /const freqNow = Number\(S\.radio\.freq\) \|\| 0;/);
  assert.match(open, /const amateurBand = amateurBandForFrequency\(freqNow\);/);
  assert.match(open, /const inBand = !!amateurBand;/);
  assert.match(open, /const targetFreq = inBand \? call : freqNow;/);
  assert.match(open, /if \(inBand\) await cmd\('setFreq', \{ value: call, autoSideband: false \}, \{ silent: true \}\);/);
  assert.match(open, /if \(inBand\) armModeOpenAlign\('RTTY'\);/);
  assert.match(open, /fréquence conservée/);
  assert.doesNotMatch(open, /\n    await cmd\('setFreq', \{ value: call/);
});

test('Le libellé RTTY affiche HORS BANDE sans appel 20 m', () => {
  const meta = app.slice(app.indexOf('function updateRttyMeta'), app.indexOf('function updateRttyComposer'));
  assert.match(meta, /const band = amateurBandForFrequency\(Number\(S\.radio\.freq\) \|\| 0\);/);
  assert.match(meta, /band \? `APPEL \$\{fmtHz\(rttyCallingForBand\(band\)\)\}` : 'HORS BANDE'/);
  assert.match(app, /amateurBandForFrequency\(Number\(S\.radio\.freq\) \|\| 0\) \|\| 'GEN'/);
});
