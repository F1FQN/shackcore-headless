'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('bloc FILTRES & AMP : bouton cyclique, préampli et atténuateur', () => {
  const html = read('public/index.html');
  const app = read('public/app.js');
  const css = read('public/styles.css');

  assert.match(html, /class="filter-matrix-title">FILTRES &amp; AMP</);
  assert.match(html, /data-action="cycleFilter"[^>]*id="fnFilter"|id="fnFilter"[^>]*data-action="cycleFilter"/s);
  assert.match(html, /id="fnFilterLabel">FILTRE 1</);
  assert.match(html, /data-action="cyclePreamp"[^>]*id="fnPreamp"|id="fnPreamp"[^>]*data-action="cyclePreamp"/s);
  assert.match(html, /id="fnPreampLabel">P\.AMP OFF</);
  for (const n of [1, 2, 3]) assert.match(html, new RegExp(`data-filter-led="${n}"`));
  for (const n of [0, 1, 2]) assert.match(html, new RegExp(`data-preamp-led="${n}"`));
  assert.match(html, /data-action="toggleAtt"[^>]*id="fnAtt"|id="fnAtt"[^>]*data-action="toggleAtt"/s);
  assert.match(html, /id="fnAttLabel">ATT OFF</);
  assert.match(html, /id="fnAttLed"/);
  assert.doesNotMatch(html, /id="filter1"/);
  assert.doesNotMatch(html, /id="filter2"/);
  assert.doesNotMatch(html, /id="filter3"/);
  assert.equal((html.match(/class="filter-slot"/g) || []).length, 0);

  assert.match(app, /function renderFilterChoice/);
  assert.match(app, /function renderPreampChoice/);
  assert.match(app, /function renderAtt/);
  assert.match(app, /fnFilterLabel/);
  assert.match(app, /fnPreampLabel/);
  assert.match(app, /fnAttLabel/);
  assert.match(app, /case 'cyclePreamp'/);
  assert.match(app, /case 'toggleAtt'/);
  assert.match(app, /\(current % 3\) \+ 1/);
  assert.match(css, /\.cycle-leds/);
  assert.match(css, /\.cycle-leds \.cycle-led\.on/);
  assert.match(css, /\.att-led\.on/);
  assert.match(css, /var\(--green\)/);
  assert.match(css, /var\(--red\)/);
});
