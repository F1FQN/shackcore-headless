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

function harness(state) {
  const calls = [];
  const fn = new Function('state', 'cmd', `
    ${functionSource('decoderWindowOpen')}
    async ${functionSource('setCompressorForVoiceMode')}
    return setCompressorForVoiceMode;
  `)(state, (action, payload) => { calls.push({ action, ...payload }); return Promise.resolve({ ok: true }); });
  return { fn, calls };
}

test('COMP ON uniquement en LSB/USB sans décodeur actif', async () => {
  const base = () => ({
    cw: { open: false }, rtty: { open: false }, sstv: { open: false },
    js8: { open: false }, rade: { open: false }, mercury: { open: false },
  });
  for (const mode of ['USB', 'LSB']) {
    const h = harness(base());
    await h.fn(mode);
    assert.deepEqual(h.calls.at(-1), { action: 'setFunc', name: 'COMP', value: 1 });
  }
  for (const mode of ['AM', 'FM', 'PKTUSB', 'PKTLSB', 'CW']) {
    const h = harness(base());
    await h.fn(mode);
    assert.deepEqual(h.calls.at(-1), { action: 'setFunc', name: 'COMP', value: 0 });
  }
  for (const win of ['rtty', 'sstv', 'js8', 'rade', 'mercury', 'cw']) {
    const state = base();
    state[win].open = true;
    const h = harness(state);
    await h.fn('USB');
    assert.deepEqual(h.calls.at(-1), { action: 'setFunc', name: 'COMP', value: 0 }, win);
  }
});

test('La restauration voix et les boutons de mode appliquent la politique COMP', () => {
  const restore = app.slice(app.indexOf('async function restoreVoiceContext'), app.indexOf('function isCwMode'));
  assert.match(restore, /await setCompressorForVoiceMode\(ctx\.mode\)/);
  const handler = app.slice(app.indexOf('function handleModeButton'), app.indexOf('function renderModeButtons'));
  assert.match(handler, /await setCompressorForVoiceMode\(next\)/);
  assert.match(handler, /await setCompressorForVoiceMode\(value\)/);
});


test('Les fermetures restaurent la voix avant le profil précédent', () => {
  const helper = app.slice(app.indexOf('function restoreModeAfterVoice'), app.indexOf('function isCwMode'));
  assert.match(helper, /restoreVoiceContext\(ctx\)[\s\S]{0,180}restoreModeProfile\(\)/);
  for (const name of ['closeSstvWindow', 'closeJs8Window', 'closeRadeWindow', 'closeRttyWindow', 'closeCwWindow']) {
    const start = app.indexOf(`function ${name}`);
    assert.ok(start >= 0, name);
    const end = app.indexOf('\n  function ', start + 10);
    assert.match(app.slice(start, end < 0 ? start + 3000 : end), /restoreModeAfterVoice\(restore, ctx\)/, name);
  }
});
