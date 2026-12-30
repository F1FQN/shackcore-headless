'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');
const beep = require(path.join(root, 'public/beep-roger.js'));

test('Le bouton BEEP ROGER est placé à gauche de VOIX', () => {
  const beepPos = html.indexOf('id="beepRogerBtn"');
  const voicePos = html.indexOf('id="voiceProfileBtn"');
  const recPos = html.indexOf('id="recorderBtn"');
  assert.ok(beepPos > 0);
  assert.ok(voicePos > beepPos);
  assert.ok(recPos > voicePos);
  assert.match(html, /class="key beep-key" id="beepRogerBtn"[\s\S]*?<span class="beep-label">BEEP ROGER<\/span><span class="beep-profile" id="beepRogerLabel"[\s\S]*?DÉSACTIVÉ/);
  assert.match(html, /<script src="beep-roger\.js"><\/script>/);
});

test('Le bouton BEEP ROGER et son profil gardent le style du bouton Voix', () => {
  assert.match(css, /\.recorder-trio\s*\{[\s\S]*?flex:\s*2\.1;/);
  assert.match(css, /\.beep-key\s*\{[\s\S]*?flex-direction:\s*column;/);
  assert.match(css, /\.beep-profile\s*\{[\s\S]*?color:\s*#ffb347;/);
  assert.match(css, /\.beep-key\.profile-active\s*\{/);
});

test('Les profils tournent dans l’ordre Désactivé → Beep → K', () => {
  assert.match(app, /const BEEP_ROGER_PROFILE_ORDER = \['off', 'beep', 'k'\];/);
  assert.match(app, /const BEEP_ROGER_PROFILE_LABELS = \{ off: 'DÉSACTIVÉ', beep: 'BEEP', k: 'K' \};/);
  assert.match(app, /function cycleBeepRogerProfile\(\)/);
  assert.match(app, /% BEEP_ROGER_PROFILE_ORDER\.length/);
  assert.match(app, /localStorage\.getItem\(BEEP_ROGER_PROFILE_STORAGE\)/);
  assert.match(app, /localStorage\.setItem\(BEEP_ROGER_PROFILE_STORAGE/);
});

test('Le générateur produit un point CW ou la lettre K', () => {
  assert.equal(beep.duration('beep'), 0.045);
  assert.ok(Math.abs(beep.duration('k') - 0.405) < 1e-9);
  assert.deepEqual(beep.segments('beep'), [{ on: true, units: 1 }]);
  assert.deepEqual(beep.segments('k'), [
    { on: true, units: 3 }, { on: false, units: 1 },
    { on: true, units: 1 }, { on: false, units: 1 },
    { on: true, units: 3 },
  ]);
  assert.equal(beep.FREQUENCY, 1000);
  assert.equal(beep.segments('off').length, 0);
});

test('Le beep est injecté dans la sortie TX et programme un PTT différé', () => {
  assert.match(app, /function startRogerBeep\(source\)/);
  assert.match(app, /if \(!rogerBeepAllowed\(S\)\) return false;/);
  assert.match(app, /const target = tx\.remoteProcessor \|\| tx\.outputGainNode;/);
  assert.match(app, /tx\.source\.disconnect\(tx\.inputGainNode\)/);
  assert.match(app, /api\.schedule\(tx\.ctx, target, profile\)/);
  assert.match(app, /setTimeout\(\(\) => \{/);
  assert.match(app, /setPtt\(false, releaseSource, \{ skipRoger: true \}\)/);
  assert.match(app, /if \(immediate\) stopRogerBeep\(\);\s*\n\s*else if \(startRogerBeep\(source\)\) return;/);
  assert.match(app, /BEEP_ROGER_SAFETY_SOURCES = new Set\(\['blur', 'hidden', 'escape', 'shutdown'\]\)/);
});

test('Le Roger beep est désactivé hors des modes voix simples', () => {
  // Seuls LSB, USB, AM et FM sont des modes voix simples ; les modes DATA
  // (PKTUSB/PKTLSB/AM-D/FM-D) et toutes les fenêtres de décodage sont exclus.
  assert.match(app, /const VOICE_MODES = new Set\(\['USB', 'LSB', 'AM', 'FM'\]\);/);
  assert.match(app, /function rogerBeepAllowed\(S = state\.snapshot\)/);
  assert.match(app, /VOICE_MODES\.has\(String\(S\?\.radio\?\.mode \|\| ''\)\.toUpperCase\(\)\) && !decoderWindowOpen\(\)/);
  assert.match(app, /function updateBeepRogerUi\(S = state\.snapshot\)/);
  assert.match(app, /const available = rogerBeepAllowed\(S\);/);
  assert.match(app, /const profile = available \? beepRogerProfile\(\) : 'off';/);
  assert.match(app, /btn\.classList\.toggle\('mode-disabled', !available\);/);
  assert.match(app, /btn\.disabled = !available \|\| guestLocked;/);
  assert.match(app, /if \(!rogerBeepAllowed\(\)\) return;/);
  assert.match(app, /updateBeepRogerUi\(S\);/);
  assert.match(css, /\.beep-key\.mode-disabled/);
});

test('Le bouton BEEP ROGER est neutralisé pour le profil SWL', () => {
  assert.match(app, /disableGuestSelector\('#beepRogerBtn, #voiceProfileBtn,/);
});

test('Les traductions de BEEP ROGER existent dans les cinq langues', () => {
  const expected = {
    en: ['ROGER BEEP', 'OFF'],
    es: ['BIP ROGER', 'DESACTIVADO'],
    it: ['BIP ROGER', 'DISATTIVATO'],
    pt: ['BIP ROGER', 'DESATIVADO'],
  };
  for (const [locale, [name, off]] of Object.entries(expected)) {
    const source = fs.readFileSync(path.join(root, `public/i18n.${locale}.js`), 'utf8');
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(source, sandbox);
    const key = Object.keys(sandbox.window).find((name) => name.startsWith('SHACKCORE_I18N'));
    assert.ok(key, locale);
    const map = sandbox.window[key].map;
    assert.equal(map['BEEP ROGER'], name, `${locale}: BEEP ROGER`);
    assert.equal(map['DÉSACTIVÉ'], off, `${locale}: DÉSACTIVÉ`);
    assert.ok(map['BEEP ROGER : cliquer pour changer de profil'], `${locale}: info-bulle`);
  }
});

test('Le programmeur audio respecte les silences du K', () => {
  const events = [];
  const param = () => ({
    value: 0,
    setValueAtTime(value, time) { events.push(['set', value, time]); },
    linearRampToValueAtTime(value, time) { events.push(['ramp', value, time]); },
  });
  const ctx = {
    currentTime: 10,
    createOscillator: () => ({
      type: '',
      frequency: param(),
      connect() {},
      disconnect() {},
      start(time) { events.push(['start', time]); },
      stop(time) { events.push(['stop', time]); },
    }),
    createGain: () => ({ gain: param(), connect() {}, disconnect() {} }),
  };
  const target = { connect() {} };
  const beepTone = beep.schedule(ctx, target, 'beep');
  const kTone = beep.schedule(ctx, target, 'k');
  assert.ok(beepTone && kTone);
  assert.ok(Math.abs(beepTone.duration - 0.045) < 1e-9);
  assert.ok(Math.abs(kTone.duration - 0.405) < 1e-9);
  assert.equal(events.filter(([kind]) => kind === 'start').length, 2);
  assert.ok(events.some(([kind, value]) => kind === 'ramp' && value === 0));
  kTone.stop();
  kTone.stop();
  beepTone.stop();
  assert.equal(events.filter(([kind]) => kind === 'stop').length >= 2, true);
});
