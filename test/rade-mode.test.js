'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const rig = fs.readFileSync(path.join(root, 'lib/hamlib-rig.js'), 'utf8');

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
  assert.ok(body >= 0, `${name} sans corps`);
  let depth = 0;
  for (let i = body; i < app.length; i++) {
    if (app[i] === '{') depth += 1;
    else if (app[i] === '}') {
      depth -= 1;
      if (depth === 0) return app.slice(start, i + 1);
    }
  }
  throw new Error(`${name} incomplète`);
}

const rade = new Function('state',
  `${functionSource('radeSidebandForBand')}\nreturn { radeSidebandForBand };`)({ rade: { version: 'v1' } });

test('RADE V1 : sideband exact par bande et fréquence', () => {
  const state = { rade: { version: 'v1' } };
  const fn = new Function('state', `${functionSource('radeSidebandForBand')}; return radeSidebandForBand;`)(state);
  assert.equal(fn('160m', 1_870_000), 'PKTLSB');
  assert.equal(fn('80m', 3_625_000), 'PKTLSB');
  assert.equal(fn('60m', 5_368_500), 'PKTUSB');
  assert.equal(fn('40m', 7_177_000), 'PKTLSB');
  assert.equal(fn('30m', 10_136_000), 'PKTUSB');
  assert.equal(fn('20m', 14_236_000), 'PKTUSB');
  assert.equal(fn('10m', 28_330_000), 'PKTUSB');
  state.rade.version = 'v2';
  assert.equal(fn('160m', 1_870_000), 'PKTUSB');
  assert.equal(fn('40m', 7_177_000), 'PKTUSB');
  assert.equal(fn('60m', 5_368_500), 'PKTUSB');
  assert.equal(fn('20m', 14_236_000), 'PKTUSB');
});

test('Les commutations VFO/bande ne peuvent plus écraser le mode RADE', () => {
  const state = { rade: { open: true }, rtty: { open: false }, sstv: { open: false }, js8: { open: false } };
  const fn = new Function('state', `${functionSource('uiAutoSideband')}; return uiAutoSideband;`)(state);
  assert.equal(fn(), false);
  state.rade.open = false;
  assert.equal(fn(), true);
  assert.match(app, /cmd\('band', \{ value: bandName, autoSideband: uiAutoSideband\(\) \}\)/);
  assert.match(app, /cmd\('cycleBand', \{ value: 1, autoSideband: uiAutoSideband\(\) \}\)/);
  assert.match(rig, /async setBand\(name, opts = \{\}\)/);
  assert.match(rig, /async cycleBand\(dir, opts = \{\}\)/);
  assert.match(rig, /case 'band': return this\.setBand\([^\n]+autoSideband: payload\.autoSideband !== false/);
  assert.match(rig, /case 'cycleBand': return this\.cycleBand\([^\n]+autoSideband: payload\.autoSideband !== false/);
});

test('Toutes les commutations RADE passent par la même règle de sideband', () => {
  const openStart = app.indexOf('async function openRadeWindow');
  const openEnd = app.indexOf('function closeRadeWindow', openStart);
  const open = app.slice(openStart, openEnd);
  assert.match(open, /state\.rade\.version = wanted/);
  assert.match(open, /const side = radeSidebandForBand\(band, freq\)/);
  assert.match(open, /cmd\('setMode', \{ value: side, width: state\.rade\.width \}/);

  const tuneStart = app.indexOf('async function tuneRadeFrequency');
  const tuneEnd = app.indexOf('function parseRadeFrequency', tuneStart);
  const tune = app.slice(tuneStart, tuneEnd);
  assert.match(tune, /const side = radeSidebandForBand\(band \|\| bandForFrequency\(hz\), hz\)/);
  assert.match(tune, /cmd\('setMode', \{ value: side, width: state\.rade\.width \|\| RADE_FILTER_WIDTHS\[0\] \}/);

  const syncStart = app.indexOf('function syncRadeWindow');
  const syncEnd = app.indexOf('const MODE_HELP_COMMON', syncStart);
  const sync = app.slice(syncStart, syncEnd);
  assert.match(sync, /const expected = radeSidebandForBand\(state\.rade\.band, freq\)/);
  assert.match(sync, /state\.rade\.modeRequested !== expected/);
  assert.match(sync, /cmd\('setMode', \{ value: expected, width: state\.rade\.width \|\| RADE_FILTER_WIDTHS\[0\] \}/);

  // Les sélecteurs de bande et la liste QSY passent par tuneRadeFrequency.
  assert.match(app, /\$\('#radeBand'\)\?\.addEventListener\('change'[\s\S]{0,260}tuneRadeFrequency\(hz, band\)/);
  assert.match(app, /\$\('#radeFreqList'\)\?\.addEventListener\('click'[\s\S]{0,360}tuneRadeFrequency\(Number\(btn\.dataset\.hz\), btn\.dataset\.band\)/);
  // Le clic FreeDV Reporter passe par openRadeWindow ou tuneRadeFrequency.
  assert.match(app, /await openRadeWindow\(wantedVersion, \{ band, freq: hz \}\)/);
  assert.match(app, /await tuneRadeFrequency\(hz, band, true\)/);
});

test('Le voyant LSB/USB suit la bande et la version RADE', () => {
  const state = { rade: { open: true, version: 'v1' } };
  const hzForBand = { '40m': 7_177_000, '60m': 5_368_500, '20m': 14_236_000, '30m': 10_136_000 };
  const fn = new Function('state', 'bandForFrequency', `${functionSource('radeSidebandForBand')}\n${functionSource('radeIndicatorSideband')}\nreturn radeIndicatorSideband;`)(
    state, (hz) => Object.keys(hzForBand).find((b) => hzForBand[b] === hz) || '40m'
  );
  assert.equal(fn({ radio: { freq: hzForBand['40m'] } }), 'LSB');
  assert.equal(fn({ radio: { freq: hzForBand['60m'] } }), 'USB');
  assert.equal(fn({ radio: { freq: hzForBand['20m'] } }), 'USB');
  assert.equal(fn({ radio: { freq: hzForBand['30m'] } }), 'USB');
  state.rade.version = 'v2';
  for (const hz of Object.values(hzForBand)) assert.equal(fn({ radio: { freq: hz } }), 'USB');
  state.rade.open = false;
  assert.equal(fn({ radio: { freq: hzForBand['40m'] } }), '');
});

test('Les voyants RADE, DATA et LSB/USB sont cumulés', () => {
  assert.match(app, /const radeLamp = state\.rade\.open \? radeIndicatorSideband\(S\) : ''/);
  assert.match(app, /if \(state\.rade\.open\) on = radeLamp === v;/);
  assert.match(app, /const cacheKey = `\$\{m\}\|[\s\S]*\|\$\{S\.radio\.freq \|\| 0\}`/);
});

test('La largeur RADE reste celle du filtre RADE à travers les commutations', () => {
  assert.match(app, /const RADE_FILTER_WIDTHS = \[3000, 1800, 600\]/);
  assert.match(app, /state\.rade\.width = RADE_FILTER_WIDTHS\[RADE_DEFAULT_FILTER - 1\]/);
  assert.match(app, /setMode', \{ value: side, width: state\.rade\.width \}/);
  assert.match(app, /setMode', \{ value: expected, width: state\.rade\.width \|\| RADE_FILTER_WIDTHS\[0\] \}/);
  assert.match(app, /\$\$\('#radeFilter button'\)[\s\S]{0,500}state\.rade\.width = RADE_FILTER_WIDTHS\[state\.rade\.filter - 1\]/);
  assert.match(app, /await cmd\('setWidth', \{ value: state\.rade\.width \}, \{ silent: true \}\);\n\s*updateRadeMeta\(\);/);
});

test('Une sélection RADE part sur la fréquence par défaut de la bande courante', () => {
  assert.match(app, /const currentBand = currentBandName\(S\);/);
  assert.match(app, /const band = options\.band \|\| \(RADE_BANDS\[currentBand\] \? currentBand : RADE_DEFAULT_BAND\)/);
  assert.match(app, /const freq = Number\(options\.freq\) > 0 \? Number\(options\.freq\) : radeCallingForBand\(band\)/);
  assert.match(app, /async function switchRadeVersion\(\)[\s\S]{0,260}await openRadeWindow\(target\);/);
});

test('En audio distant, RADE coupe la voie micro brute et réutilise le pont TX', () => {
  assert.match(app, /const rawTxTarget = (?:tx\.voiceChain\?\.input \|\| )?tx\.remoteProcessor \|\| tx\.outputGainNode/);
  assert.match(app, /tx\.inputAnalyser\.disconnect\(rawTxTarget\)/);
  assert.match(app, /if \(tx\.remoteProcessor\) outNode\.connect\(tx\.remoteProcessor\)/);
  assert.match(app, /const rawTxTarget = (?:tx\.voiceChain\?\.input \|\| )?tx\.remoteProcessor \|\| tx\.outputGainNode;[\s\S]{0,220}tx\.inputAnalyser\.connect\(rawTxTarget\)/);
});
