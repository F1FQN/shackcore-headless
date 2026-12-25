'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('public/index.html', 'utf8');
const app = fs.readFileSync('public/app.js', 'utf8');

test('le réglage ÉMISSION GAIN AUDIO USB pilote USB_AF', () => {
  assert.match(html, /<label>GAIN AUDIO USB<\/label><input[^>]*id="txUsbAf"[^>]*data-level="USB_AF"/);
  assert.match(html, /id="txUsbAfOut">42 %/);
  assert.doesNotMatch(html, /<label>GAIN MICRO<\/label>/);
  assert.doesNotMatch(html, /id="txMic"/);
  assert.match(app, /setRange\('txUsbAf', local\('USB_AF', L\.USB_AF \?\? 0\.42\)/);
  assert.match(app, /#txPower, #txUsbAf/);
  assert.match(app, /LEVEL_PCT = new Set\(\[[\s\S]*'USB_AF'/);
  // Le potentiomètre GAIN MICRO USB du bloc RÉGLAGES reste sur MICGAIN.
  assert.match(html, /<span>GAIN MICRO USB<\/span><b id="micValue">/);
  assert.match(app, /bindPot\('potMic', 'MICGAIN', 'micValue'\)/);
});
