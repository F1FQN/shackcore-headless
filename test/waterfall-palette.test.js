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

test('La palette waterfall est un arc-en-ciel contrasté', () => {
  const match = app.match(/const WATERFALL_COLOR_STOPS = (\[[\s\S]*?\]);/);
  assert.ok(match, 'stops introuvables');
  const stops = new Function(`return ${match[1]}`)();
  assert.ok(stops.length >= 12);
  assert.deepEqual(stops[0], [0, 0, 0, 8]);
  assert.deepEqual(stops.at(-1), [1, 230, 70, 58]);
  for (let i = 1; i < stops.length; i++) assert.ok(stops[i][0] > stops[i - 1][0]);
  const has = (pred) => stops.some(pred);
  assert.ok(has(([, r, g, b]) => r < 10 && g > 40 && b > 160), 'bleu vif');
  assert.ok(has(([, r, g, b]) => r < 20 && g > 230 && b > 80 && b < 180), 'cyan/vert');
  assert.ok(has(([, r, g, b]) => r > 150 && g > 220 && b < 60), 'jaune');
  assert.ok(has(([, r, g, b]) => r > 220 && g > 50 && g < 110 && b < 80), 'rouge adouci');
});

test('La palette classique, les spectres secondaires et RADE partagent les mêmes arrêts', () => {
  assert.match(app, /function waterfallColorAt\(t, stops = WATERFALL_COLOR_STOPS\)/);
  assert.match(app, /const \[rr, gg, bb\] = waterfallColorAt\(t\);/);
  assert.match(app, /function radeWaterfallColor\([\s\S]*?return waterfallColorAt\(waterfallContrast\(t\)\);/);
  assert.match(app, /function waterfallContrast\(t\)/);
  assert.match(app, /t = waterfallContrast\(t\);/);
  assert.doesNotMatch(app, /RADE_WF_STOPS/);
});

test('Les niveaux faibles, moyens et forts se distinguent nettement', () => {
  const match = app.match(/const WATERFALL_COLOR_STOPS = (\[[\s\S]*?\]);/);
  const stops = new Function(`return ${match[1]}`)();
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const fn = new Function('clamp', `return (${functionSource('waterfallColorAt')})`) (clamp);
  const low = fn(0.05, stops);
  const mid = fn(0.60, stops);
  const high = fn(0.95, stops);
  assert.ok(low[2] < 80 && low[0] < 20, 'faible = bleu sombre');
  assert.ok(mid[1] > 200 && mid[0] < 60, 'moyen = vert');
  assert.ok(high[0] > 235 && high[1] > 70 && high[1] < 105 && high[2] < 70, 'fort = rouge adouci');
});


test('L’étalement de contraste sépare bruit, signaux moyens et forts', () => {
  const black = Number(app.match(/const WATERFALL_BLACK_LEVEL = ([0-9.]+);/)[1]);
  const white = Number(app.match(/const WATERFALL_WHITE_LEVEL = ([0-9.]+);/)[1]);
  assert.ok(black >= 0 && white > black && white < 1);
  assert.equal(black, 0);
  assert.ok(white >= 0.25 && white <= 0.40);
});
