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

test('SSTV : FIL1 est la valeur par défaut explicite', () => {
  assert.match(app, /const SSTV_DEFAULT_FILTER = 1;/);
  const open = app.slice(app.indexOf('async function openSstvWindow'), app.indexOf('function closeSstvWindow'));
  assert.match(open, /state\.sstv\.filter = SSTV_DEFAULT_FILTER/);
  assert.match(open, /cmd\('setFilter', \{ value: SSTV_DEFAULT_FILTER \}/);
  assert.match(app, /\$\$\('#sstvFilter button'\)\.forEach\(\(b\) => b\.classList\.toggle\('active', Number\(b\.dataset\.sstvFilter\) === \(state\.sstv\.filter \|\| SSTV_DEFAULT_FILTER\)\)\)/);
});

test('SSTV réaffirme FIL1 si un mode précédent restaure un filtre étroit', () => {
  const cmds = [];
  const S = { radio: { mode: 'PKTLSB', filter: 3, width: 500 } };
  const state = { sstv: { open: true, filter: 1, sideband: 'LSB', switchingUntil: 0 } };
  const run = new Function('state', 'cmd', '$', 'closeSstvWindow', 'toast', 'updateSstvMeta', 'updateSstvTxUi', 'sidebandOfMode', 'clamp', `
    ${functionSource('sidebandOfMode')}
    ${functionSource('syncSstvWindow')}
    return syncSstvWindow;
  `)(state, (action, payload) => { cmds.push({ action, ...payload }); return Promise.resolve({ ok: true }); }, () => ({}), () => {}, () => {}, () => {}, () => {}, null, (v, lo, hi) => Math.min(hi, Math.max(lo, v)));
  run(S);
  assert.deepEqual(cmds, [{ action: 'setFilter', value: 1 }]);
  assert.ok(state.sstv.filterRequestedUntil > Date.now());
});
