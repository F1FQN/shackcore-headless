'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DEFAULTS, normalizeAudioProfile } = require('../lib/config');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

test('Le profil audio serveur est normalisé et borné', () => {
  assert.deepEqual(DEFAULTS.audioProfiles, {});
  const p = normalizeAudioProfile({
    inputId: 42, inputLabel: '  Entrée RX  ', inputGain: 9, volume: -2,
    monitor: false, autoStart: false, consent: true,
    outputChosen: true, savedAt: 1234,
  });
  assert.equal(p.inputId, '');
  assert.equal(p.inputLabel, 'Entrée RX');
  assert.equal(p.inputGain, 2);
  assert.equal(p.volume, 0);
  assert.equal(p.monitor, false);
  assert.equal(p.autoStart, false);
  assert.equal(p.consent, true);
  assert.equal(p.outputChosen, true);
  assert.equal(p.savedAt, 1234);
});

test('Le serveur conserve une copie de secours par client propriétaire', () => {
  assert.match(server, /function audioProfileKey\(req\)/);
  assert.match(server, /if \(p === '\/api\/audio\/prefs'\)/);
  assert.match(server, /session\.role !== 'owner'/);
  assert.match(server, /normalizeAudioProfile\(body\?\.profile/);
  assert.match(server, /config\.audioProfiles = Object\.fromEntries\(kept\)/);
});

test('Le client sauvegarde le profil audio sur le serveur et le restaure si le stockage local est vide', () => {
  assert.match(app, /function scheduleAudioProfileSave\(profile\)/);
  assert.match(app, /api\('\/api\/audio\/prefs', \{ profile: pending \}\)/);
  assert.match(app, /async function restoreAudioProfileIfNeeded\(\)/);
  assert.match(app, /if \(local && Object\.keys\(local\)\.length\) return;/);
  assert.match(app, /const res = await api\('\/api\/audio\/prefs'\)/);
  assert.match(app, /localStorage\.setItem\(AUDIO_PREFS_KEY, JSON\.stringify\(res\.profile\)\)/);
  assert.match(app, /if \(status\.role === 'owner'\) \{[\s\S]*?restoreAudioProfileIfNeeded\(\)/);
  assert.match(app, /savedAt: Date\.now\(\)/);
});

test('Les sources Monitor et loopback sont exclues des micros et de la présélection', () => {
  assert.match(app, /const monitorInputRe = \/monitor\|loopback\/i;/);
  assert.match(app, /const generalInputs = inputs\.filter\(\(d\) => !radioInputRe\.test\(d\.label \|\| ''\)\s*\n\s*&& !monitorInputRe\.test\(d\.label \|\| ''\)\);/);
  assert.match(app, /const monitorInputIds = new Set\(inputs\.filter\(\(d\) => monitorInputRe\.test\(d\.label \|\| ''\)\)/);
  assert.match(app, /monitorInputRe\.test\(state\.txAudio\.micLabel \|\| ''\)/);
  assert.match(app, /state\.txAudio\.micLabel = '';\s*\n\s*state\.txAudio\.micChosen = false;/);
  assert.match(app, /const monitorOutputRe = \/monitor\|loopback\/i;/);
  assert.match(app, /!monitorOutputRe\.test\(d\.label \|\| ''\)/);
});

test('Un micro mémorisé disparu est remplacé par une présélection de vrai micro', () => {
  assert.match(app, /else if \(visible && state\.txAudio\.micChosen && state\.txAudio\.micLabel\) \{/);
  assert.match(app, /Le micro mémorisé a disparu/);
});

test('Les préférences audio SWL sont isolées du profil audio du propriétaire', () => {
  assert.match(app, /GUEST_AUDIO_PREFS_KEY = 'shackcore\.audio\.guest\.v2'/);
  assert.match(app, /state\.auth\?\.role === 'guest' \? GUEST_AUDIO_PREFS_KEY : AUDIO_PREFS_KEY/);
  assert.match(app, /function saveAudioLabels\(\) \{[\s\S]*?if \(state\.auth\?\.role !== 'owner'\) return;/);
});
