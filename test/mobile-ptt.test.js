'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');

test('PTT fixé en bas de l’écran en portrait mobile', () => {
  assert.match(css, /\.ptt \{[\s\S]*?position: fixed;[\s\S]*?left: 11px;[\s\S]*?right: 11px;[\s\S]*?bottom: calc\(8px \+ env\(safe-area-inset-bottom, 0px\)\);[\s\S]*?z-index: 60;/);
  assert.match(css, /\.app \{ padding-bottom: calc\(76px \+ env\(safe-area-inset-bottom, 0px\)\); \}/);
  assert.match(css, /\.rig-scale \{[^}]*will-change: auto/);
});
