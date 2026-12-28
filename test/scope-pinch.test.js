'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');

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

test('Le pinch-to-zoom suit les largeurs du scope IC-7300', () => {
  const spansMatch = app.match(/const SCOPE_SPANS = (\[[^\]]+\]);/);
  assert.ok(spansMatch, 'SCOPE_SPANS introuvable');
  const spans = new Function(`return ${spansMatch[1]}`)();
  assert.deepEqual(spans, [5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000]);
  const helpers = new Function('SCOPE_SPANS', `${functionSource('nearestScopeSpan')}\n${functionSource('scopePinchSpan')}\nreturn { nearestScopeSpan, scopePinchSpan };`)(spans);
  assert.equal(helpers.scopePinchSpan(50000, 1), 50000);
  assert.equal(helpers.scopePinchSpan(50000, 2), 20000);
  assert.equal(helpers.scopePinchSpan(50000, 0.5), 100000);
  assert.equal(helpers.scopePinchSpan(20000, 1.8), 10000);
  assert.equal(helpers.scopePinchSpan(50000, 50), 5000);
  assert.equal(helpers.scopePinchSpan(50000, 0.01), 1000000);
  assert.equal(helpers.nearestScopeSpan(35000), 20000);
});

test('Le pinch est actif uniquement en portrait et remplace le glissement', () => {
  const start = app.indexOf('zone.addEventListener(\'touchstart\'');
  const end = app.indexOf('zone.addEventListener(\'touchcancel\'', start);
  assert.ok(start > 0 && end > start);
  const touch = app.slice(start, end);
  assert.match(touch, /e\.touches\.length === 2 && scopePinchEnabled\(\)/);
  assert.match(app, /const scopePinchEnabled = \(\) => window\.matchMedia\?\.\('\(orientation: portrait\), \(max-aspect-ratio: 1\/1\)'\)\?\.matches === true;/);
  assert.match(touch, /scopeTouch = null;\s*\n\s*state\.scopeTouchMoved = true;/);
  assert.match(touch, /if \(scopePinch\) \{\s*\n\s*if \(e\.touches\.length !== 2\) return;\s*\n\s*e\.preventDefault\(\);/);
  assert.match(touch, /sendScopePinch\(scopePinchSpan\(scopePinch\.startSpan, pinchDistance\(a, b\) \/ scopePinch\.startDistance\)\)/);
  assert.match(app, /scopeSpanPending = span;\s*\n\s*scopeSpanPendingAt = Date\.now\(\);\s*\n\s*const text = fmtSpan\(span\);/);
  assert.match(touch, /if \(!scopeTouch \|\| e\.touches\.length !== 1\) return;/);
  assert.match(touch, /applyTune\(steps \* step\);/);
});

test('Le relâchement du pinch envoie le dernier palier demandé', () => {
  const start = app.indexOf('zone.addEventListener(\'touchend\'');
  const end = app.indexOf('zone.addEventListener(\'touchcancel\'', start);
  const touch = app.slice(start, end);
  assert.match(touch, /if \(scopePinch\) \{/);
  assert.match(touch, /sendScopePinch\(scopePinch\.target, true\);/);
  assert.match(touch, /scopePinch = null;/);
  assert.match(touch, /if \(e\.touches\.length === 0\) scopeTouch = null;/);
});

test('Le HUD affiche immédiatement le span demandé pendant le geste', () => {
  const hud = app.slice(app.indexOf('function renderScopeHud'), app.indexOf('function updateScopeHud', app.indexOf('function renderScopeHud')));
  assert.match(hud, /const spanText = fmtSpan\(scopeSpanPending \?\? S\.scope\.span\);/);
  assert.match(hud, /Date\.now\(\) - scopeSpanPendingAt >= 1500/);
});

test('Le scope reste une surface tactile sans zoom navigateur en portrait', () => {
  assert.match(css, /@media \(orientation: portrait\), \(max-aspect-ratio: 1\/1\) \{\s*\n\s*#scopeZone \{ touch-action: none; \}/);
});
