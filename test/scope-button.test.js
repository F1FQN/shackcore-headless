'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');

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

test('Le bouton SCOPE est un commutateur 2D/3D, plus un accès aux réglages', () => {
  assert.doesNotMatch(html, /<button data-open-settings="scope">/);
  assert.match(html, /id="scopeViewBtn"[^>]*data-screen-action="scopeView"/);
  assert.match(html, /<span class="softkey-span-main">SCOPE<\/span>/);
  assert.match(html, /id="scopeViewValue">2D<\/span>/);
  assert.match(app, /if \(a === 'scopeView'\) cycleScopeView\(\);/);
  assert.match(app, /function cycleScopeView\(\)/);
  assert.match(app, /function updateScopeViewUi\(S = state\.snapshot\)/);
  assert.match(app, /updateScopeViewUi\(S\);/);
});

test('SCOPE est en 2D par défaut puis alterne vers 3D', () => {
  const mode = new Function('state', `${functionSource('scopeViewMode')}; return scopeViewMode;`)({});
  assert.equal(mode({ scope: {} }), '2D');
  assert.equal(mode({ scope: { spectrum3d: false } }), '2D');
  assert.equal(mode({ scope: { spectrum3d: true } }), '3D');
  assert.match(app, /const next = current === '3D' \? '2D' : '3D';/);
  assert.match(app, /cmd\('setScope', \{ spectrum3d: next === '3D' \}, \{ silent: true \}\)/);
});
