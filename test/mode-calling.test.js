'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');

function constSource(name) {
  const start = app.indexOf(`const ${name} = {`);
  assert.ok(start >= 0, `${name} introuvable`);
  let depth = 0;
  for (let i = app.indexOf('{', start); i < app.length; i++) {
    if (app[i] === '{') depth += 1;
    else if (app[i] === '}') {
      depth -= 1;
      if (depth === 0) return app.slice(start, i + 1);
    }
  }
  throw new Error(`${name} incomplet`);
}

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

const names = ['RTTY_CALLING_EU', 'RTTY_CALLING_US', 'JS8_CALLING_EU', 'JS8_CALLING_US', 'SSTV_CALLING_EU', 'SSTV_CALLING_US'];
const harness = new Function('state', `${names.map(constSource).join('\n')}\n${functionSource('stationCallingRegion')}\nreturn { stationCallingRegion, ${names.join(', ')} };`);

test('Région d’appel : profil US, UE, et repli indicatif sur UTC', () => {
  const run = (timezone, callsign) => harness({ config: { station: { timezone, callsign } } });
  assert.equal(run('Europe/Paris', 'F1FQN').stationCallingRegion(), 'EU');
  assert.equal(run('America/New_York', 'F1FQN').stationCallingRegion(), 'US');
  assert.equal(run('UTC', 'W1ABC').stationCallingRegion(), 'US');
  assert.equal(run('UTC', 'F1FQN').stationCallingRegion(), 'EU');
  assert.equal(run('', 'VE3ABC').stationCallingRegion(), 'US');
  assert.equal(run('', 'F1FQN').stationCallingRegion(), 'EU');
});

test('Les fréquences d’appel RTTY/SSTV/JS8 suivent bien EU/US', () => {
  const eu = harness({ config: { station: { timezone: 'Europe/Paris', callsign: 'F1FQN' } } });
  const us = harness({ config: { station: { timezone: 'America/New_York', callsign: 'W1ABC' } } });
  // RTTY : seule la 40 m change entre EU et US.
  assert.equal(eu.RTTY_CALLING_EU['80m'], 3_590_000);
  assert.equal(us.RTTY_CALLING_US['80m'], 3_590_000);
  assert.equal(eu.RTTY_CALLING_EU['40m'], 7_040_000);
  assert.equal(us.RTTY_CALLING_US['40m'], 7_080_000);
  // SSTV : 80 m et 40 m diffèrent.
  assert.equal(eu.SSTV_CALLING_EU['80m'], 3_730_000);
  assert.equal(us.SSTV_CALLING_US['80m'], 3_845_000);
  assert.equal(eu.SSTV_CALLING_EU['40m'], 7_043_000);
  assert.equal(us.SSTV_CALLING_US['40m'], 7_171_000);
  // JS8 : 30 m diffère.
  assert.equal(eu.JS8_CALLING_EU['30m'], 10_130_000);
  assert.equal(us.JS8_CALLING_US['30m'], 10_136_000);
});

test('Les tables RTTY et JS8 couvrent toutes les bandes, SSTV sauf 60 m et 30 m', () => {
  const h = harness({ config: { station: { timezone: 'Europe/Paris', callsign: 'F1FQN' } } });
  const all = ['160m','80m','60m','40m','30m','20m','17m','15m','12m','10m','6m'];
  for (const band of all) {
    assert.ok(h.RTTY_CALLING_EU[band], `RTTY EU ${band}`);
    assert.ok(h.RTTY_CALLING_US[band], `RTTY US ${band}`);
    assert.ok(h.JS8_CALLING_EU[band], `JS8 EU ${band}`);
    assert.ok(h.JS8_CALLING_US[band], `JS8 US ${band}`);
  }
  for (const band of all.filter((b) => b !== '60m' && b !== '30m')) {
    assert.ok(h.SSTV_CALLING_EU[band], `SSTV EU ${band}`);
    assert.ok(h.SSTV_CALLING_US[band], `SSTV US ${band}`);
  }
  assert.equal(h.SSTV_CALLING_EU['60m'], undefined);
  assert.equal(h.SSTV_CALLING_EU['30m'], undefined);
});

test('Les ouvertures RTTY, SSTV et JS8 utilisent les tables d’appel', () => {
  assert.match(app, /function rttyCallingForBand\(band\)[\s\S]{0,180}stationCallingRegion\(\)/);
  assert.match(app, /function js8CallingForBand\(band\)[\s\S]{0,180}stationCallingRegion\(\)/);
  const rtty = functionSource('openRttyWindow');
  const sstv = functionSource('openSstvWindow');
  const js8 = functionSource('openJs8Window');
  assert.match(rtty, /const call = inBand \? rttyCallingForBand\(amateurBand\) : 0;/);
  assert.match(rtty, /if \(inBand\) await cmd\('setFreq', \{ value: call, autoSideband: false \}/);
  assert.match(sstv, /const freq = \(stationCallingRegion\(\) === 'US' \? SSTV_CALLING_US : SSTV_CALLING_EU\)\[band\]/);
  assert.match(sstv, /cmd\('setFreq', \{ value: freq, autoSideband: false \}/);
  assert.match(js8, /const freq = js8CallingForBand\(band\)/);
  assert.match(js8, /cmd\('setFreq', \{ value: freq, autoSideband: false \}/);
});

test('Les touches de bande en RADE/JS8 reprennent la fréquence d’appel par défaut', () => {
  assert.match(app, /function switchOpenModeBand\(bandName\)/);
  assert.match(app, /if \(state\.rade\.open && RADE_BANDS\[bandName\]\)[\s\S]{0,220}tuneRadeFrequency\(radeCallingForBand\(bandName\), bandName\)/);
  assert.match(app, /if \(state\.js8\.open\)[\s\S]{0,260}js8CallingForBand\(bandName\)/);
  assert.match(app, /if \(switchOpenModeBand\(bandName\)\) return;/);
  assert.match(app, /const nextBand = cycleMainBandName\(1\);[\s\S]{0,140}switchOpenModeBand\(nextBand\)/);
});

test('Le changement de bande JS8 conserve la largeur JS8', () => {
  assert.match(app, /if \(state\.js8\.open\)[\s\S]{0,160}const width = Number\(state\.snapshot\?\.radio\?\.width\) \|\| 3000;[\s\S]{0,120}setMode', \{ value: modeForAudioData\('JS8', 'USB'\), width \}/);
});
