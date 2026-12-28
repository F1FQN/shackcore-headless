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
const voice = require(path.join(root, 'public/voice-processor.js'));

test('Le bouton Voix est placé à gauche de l’enregistreur', () => {
  const voicePos = html.indexOf('id="voiceProfileBtn"');
  const recPos = html.indexOf('id="recorderBtn"');
  assert.ok(voicePos > 0);
  assert.ok(recPos > voicePos);
  assert.match(html, /class="key voice-key" id="voiceProfileBtn"[\s\S]*?<span class="voice-label">VOIX<\/span><span class="voice-profile" id="voiceProfileLabel"[\s\S]*?NORMAL/);
  assert.match(html, /<script src="voice-processor\.js"><\/script>/);
});

test('Le bouton Voix garde la forme des touches et le profil est en orange', () => {
  assert.match(css, /\.recorder-trio\s*\{[\s\S]*?flex:\s*2\.1;/);
  assert.match(css, /\.voice-key\s*\{[\s\S]*?flex-direction:\s*column;/);
  assert.match(css, /\.voice-profile\s*\{[\s\S]*?color:\s*#ffb347;/);
});

test('Les trois profils tournent dans l’ordre Standard → Locale → DX', () => {
  assert.deepEqual(voice.PROFILE_ORDER, ['standard', 'locale', 'dx']);
  assert.equal(voice.PROFILES.standard.bypass, true);
  assert.ok(voice.PROFILES.locale);
  assert.ok(voice.PROFILES.dx);
  assert.match(app, /const VOICE_PROFILE_ORDER = \['standard', 'locale', 'dx'\];/);
  assert.match(app, /const VOICE_PROFILE_LABELS = \{ standard: 'NORMAL', locale: 'STUDIO', dx: 'DX' \};/);
  assert.match(app, /function cycleVoiceProfile\(\)/);
  assert.match(app, /% VOICE_PROFILE_ORDER\.length/);
  assert.match(app, /localStorage\.getItem\(VOICE_PROFILE_STORAGE\)/);
  assert.match(app, /localStorage\.setItem\(VOICE_PROFILE_STORAGE/);
});

test('Les profils Locale et DX ont les bons réglages', () => {
  const locale = voice.PROFILES.locale;
  const dx = voice.PROFILES.dx;
  assert.equal(locale.hpf, 90);
  assert.equal(locale.shelf.gain, 1.5);
  assert.equal(locale.presence1.frequency, 2900);
  assert.equal(locale.compressor.ratio, 3);
  assert.equal(locale.lpf, 2900);
  assert.equal(dx.hpf, 160);
  assert.equal(dx.presence2.gain, 6);
  assert.equal(dx.compressor.ratio, 5);
  assert.equal(dx.lpf, 2900);
  assert.ok(locale.makeup <= 1.0);
  assert.ok(dx.makeup <= 1.0);
});

test('La chaîne vocale est insérée dans les deux chemins TX', () => {
  assert.match(app, /const voiceChain = connectTxVoiceChain\(ctx, inputAnalyser, outputGainNode\);/);
  assert.match(app, /const voiceChain = connectTxVoiceChain\(ctx, inputAnalyser, processor\);/);
  assert.match(app, /voiceChain,\s*\n\s*inputLevel/);
  assert.match(app, /remoteProcessor: processor, voiceChain,/);
  assert.match(app, /voiceChain: null/);
  assert.match(app, /inputNode\.connect\(chain\.input\);\s*\n\s*chain\.output\.connect\(targetNode\);/);
});

test('RADE contourne la chaîne vocale et la rebranche à la fermeture', () => {
  const rade = app.slice(app.indexOf('function setupRadeAudio'), app.indexOf('function setRadeMonitor'));
  assert.match(rade, /tx\.voiceChain\?\.input \|\| tx\.remoteProcessor \|\| tx\.outputGainNode/);
  const teardown = app.slice(app.indexOf('function teardownRadeAudio'), app.indexOf('// ------------------------------------------------ spectres RADE'));
  assert.match(teardown, /tx\.voiceChain\?\.input \|\| tx\.remoteProcessor \|\| tx\.outputGainNode/);
});

test('Le bouton Voix est neutralisé pour le profil SWL', () => {
  assert.match(app, /disableGuestSelector\('#beepRogerBtn, #voiceProfileBtn,/);
});

test('La traduction du bouton et des profils existe dans les cinq langues', () => {
  for (const locale of ['en', 'es', 'it', 'pt']) {
    const source = fs.readFileSync(path.join(root, `public/i18n.${locale}.js`), 'utf8');
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(source, sandbox);
    const key = Object.keys(sandbox.window).find((name) => name.startsWith('SHACKCORE_I18N'));
    assert.ok(key, locale);
    const map = sandbox.window[key].map;
    assert.ok(map.VOIX, `${locale}: VOIX`);
    assert.ok(map.NORMAL, `${locale}: NORMAL`);
    assert.ok(map.STUDIO, `${locale}: STUDIO`);
    assert.equal(map.DX, 'DX');
  }
});


test('La chaîne se construit et les gains de profil se croisent', () => {
  const param = () => ({ value: 0, cancelScheduledValues() {}, setTargetAtTime() {} });
  const node = () => ({ connect() {} });
  const ctx = {
    currentTime: 0,
    createGain: () => ({ ...node(), gain: param() }),
    createBiquadFilter: () => ({ ...node(), type: '', frequency: param(), Q: param(), gain: param() }),
    createDynamicsCompressor: () => ({ ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    createWaveShaper: () => ({ ...node(), curve: null, oversample: '' }),
  };
  const chain = voice.build(ctx);
  assert.equal(chain.profile, 'standard');
  assert.equal(chain.dry.gain.value, 1);
  assert.equal(chain.branches.locale.gain.value, 0);
  assert.equal(chain.branches.dx.gain.value, 0);
  voice.setProfile(chain, 'locale', { immediate: true });
  assert.equal(chain.dry.gain.value, 0);
  assert.equal(chain.branches.locale.gain.value, 1);
  assert.equal(chain.branches.dx.gain.value, 0);
  voice.setProfile(chain, 'dx', { immediate: true });
  assert.equal(chain.dry.gain.value, 0);
  assert.equal(chain.branches.locale.gain.value, 0);
  assert.equal(chain.branches.dx.gain.value, 1);
  voice.setProfile(chain, 'standard', { immediate: true });
  assert.equal(chain.dry.gain.value, 1);
  assert.equal(chain.branches.locale.gain.value, 0);
  assert.equal(chain.branches.dx.gain.value, 0);
});
