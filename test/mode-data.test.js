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

const helpers = new Function('window', `
  ${functionSource('rttySidebandForFreq')}
  ${functionSource('sstvSidebandForFreq')}
  ${functionSource('dataModeForSideband')}
  ${functionSource('sidebandOfMode')}
  return { rttySidebandForFreq, sstvSidebandForFreq, dataModeForSideband, sidebandOfMode };
`)({});

test('RTTY et SSTV utilisent les variantes DATA et l’exception 60 m USB', () => {
  assert.equal(helpers.rttySidebandForFreq(5_354_500), 'USB');
  assert.equal(helpers.rttySidebandForFreq(7_040_000), 'LSB');
  assert.equal(helpers.rttySidebandForFreq(10_140_000), 'USB');
  assert.equal(helpers.dataModeForSideband('LSB'), 'PKTLSB');
  assert.equal(helpers.dataModeForSideband('USB'), 'PKTUSB');
  assert.equal(helpers.sstvSidebandForFreq(5_354_500), 'USB');
  assert.equal(helpers.sstvSidebandForFreq(7_043_000), 'LSB');
  assert.equal(helpers.sstvSidebandForFreq(14_230_000), 'USB');
  assert.equal(helpers.sidebandOfMode('PKTLSB'), 'LSB');
  assert.equal(helpers.sidebandOfMode('PKTUSB'), 'USB');
  assert.equal(helpers.sidebandOfMode('USB'), 'USB');
  assert.equal(helpers.sidebandOfMode('LSB'), 'LSB');
});

test('Les modes data sont appliqués par RTTY, SSTV et MERCURY', () => {
  const rttyOpen = app.slice(app.indexOf('async function openRttyWindow'), app.indexOf('function closeRttyWindow'));
  const rttyBand = app.slice(app.indexOf('async function applyRttyBand'), app.indexOf('function rttyVfoDir'));
  const rttySide = app.slice(app.indexOf('function setRttySideband'), app.indexOf('async function autoDetectRttyCenter'));
  assert.match(rttyOpen, /cmd\('setMode', \{ value: dataModeForSideband\(state\.rtty\.sideband\)/);
  assert.match(rttyBand, /cmd\('setMode', \{ value: dataModeForSideband\(side\)/);
  assert.match(rttySide, /cmd\('setMode', \{ value: dataModeForSideband\(sb\)/);
  const sstvOpen = app.slice(app.indexOf('async function openSstvWindow'), app.indexOf('function closeSstvWindow'));
  const sstvBand = app.slice(app.indexOf('async function applySstvBand'), app.indexOf('async function setSstvSideband'));
  assert.match(sstvOpen, /cmd\('setMode', \{ value: dataModeForSideband\(state\.sstv\.sideband\)/);
  assert.match(sstvBand, /cmd\('setMode', \{ value: dataModeForSideband\(side\)/);
  const mercury = app.slice(app.indexOf('async function openMercuryWindow'), app.indexOf('function closeMercuryWindow'));
  assert.match(mercury, /cmd\('setMode', \{ value: 'PKTUSB'/);
  assert.match(mercury, /applyModeProfile\('MERCURY'\)/);
  assert.match(app, /if \(action === 'start'\) \{[\s\S]{0,150}cmd\('setMode', \{ value: 'PKTUSB'/);
});

test('Les synchronisations RTTY/SSTV acceptent les modes DATA', () => {
  const rtty = app.slice(app.indexOf('function syncRttyWindow'), app.indexOf('function updateRttyMeta'));
  const sstv = app.slice(app.indexOf('function syncSstvWindow'), app.indexOf('function updateSstvMeta'));
  assert.match(rtty, /const sideMode = sidebandOfMode\(mode\)/);
  assert.match(rtty, /if \(!sideMode\) return/);
  assert.match(sstv, /const sideMode = sidebandOfMode\(mode\)/);
  assert.match(sstv, /if \(!sideMode\) \{/);
});

test('MERCURY reste en DATA au changement de bande', () => {
  assert.match(app, /!state\.rtty\.open && !state\.sstv\.open && !state\.js8\.open && !state\.rade\.open && !state\.mercury\?\.open/);
  assert.match(app, /async function openMercuryWindow\(\)[\s\S]{0,450}state\.mercury\.open = true/);
});

test('Les voyants cumulent mode, DATA et côté radio', () => {
  assert.match(app, /\$\{!!state\.mercury\.open\}/);
  assert.match(app, /else on = sidebandOfMode\(m\) === v;/);
  assert.doesNotMatch(app, /state\.rtty\.open \|\| state\.sstv\.open \|\| state\.js8\.open\) on = false/);
  assert.match(app, /if \(v === 'DATA'\) on = data;/);
  assert.match(app, /if \(v === 'MERCURY'\) on = !!state\.mercury\.open;/);
});

test('Les filtres RTTY conservent 500/250/50 Hz en mode DATA', () => {
  assert.match(app, /const RTTY_FILTER_WIDTHS = \[500, 250, 50\]/);
  assert.match(app, /async function applyRttyFilterWidth/);
  assert.match(app, /async function setRttyFilter\(value\)[\s\S]{0,120}applyRttyFilterWidth\(value\)/);
  assert.match(app, /applyRttyFilterWidth\(RTTY_DEFAULT_FILTER\)/);
  assert.match(app, /applyRttyFilterWidth\(state\.rtty\.filter \|\| RTTY_DEFAULT_FILTER\)/);
});

test('Le voyant FIL RTTY reste sur le filtre choisi malgré la largeur DATA', () => {
  assert.match(app, /Number\(b\.dataset\.rttyFilter\) === \(state\.rtty\.filter \|\| RTTY_DEFAULT_FILTER\)/);
});
