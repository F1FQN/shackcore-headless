'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'styles.css'), 'utf8');

test('fenêtre de consentement audio : panneau et textes agrandis', () => {
  assert.match(css, /\.audio-consent-card \{[\s\S]*?width: min\(760px, 94vw\);[\s\S]*?padding: 38px 44px 32px;/);
  assert.match(css, /\.audio-consent-text \{[^}]*font-size: 16px;/);
  assert.match(css, /\.audio-consent-note \{[^}]*font-size: 11px;/);
  assert.match(css, /body\.desktop-shell \.audio-consent-card \{ width: min\(1400px, 92vw\); padding: 48px 58px 38px; \}/);
  assert.match(css, /body\.desktop-shell \.audio-consent-card h2 \{ font-size: 48px;/);
  assert.match(css, /body\.desktop-shell \.audio-consent-text \{[^}]*font-size: 21px;/);
  assert.match(css, /body\.desktop-shell \.audio-consent-note \{[^}]*font-size: 14px;/);
});

test('fenêtre de consentement audio : boutons plus lisibles et repli mobile', () => {
  assert.match(css, /\.audio-consent-main \{[^}]*height: 48px !important;[\s\S]*?font-size: 13px !important;/);
  assert.match(css, /\.audio-consent-later \{[^}]*height: 48px !important;[^}]*font-size: 12px !important;/);
  assert.match(css, /@media \(max-width: 520px\) \{ \.audio-consent-card \{ padding: 28px 20px 24px; \}/);
  assert.match(css, /max-height: calc\(100dvh - 32px\);/);
});
