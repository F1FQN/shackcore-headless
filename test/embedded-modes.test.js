'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public', 'styles.css'), 'utf8');

function block(source, startMarker) {
  const start = source.indexOf(startMarker);
  assert.ok(start >= 0, `bloc introuvable : ${startMarker}`);
  return source.slice(start, source.indexOf('\n  function ', start + startMarker.length));
}

test('Les modes utilisent le défilement intégré ; JS8 passe en plein écran', () => {
  for (const marker of [
    'function openRttyWindow()',
    'function closeRttyWindow(',
    'function openSstvWindow()',
    'function closeSstvWindow(',
    'function openJs8Window()',
    'function closeJs8Window(',
    'function openMercuryWindow()',
    'function closeMercuryWindow(',
    'function openRadeWindow(',
    'function closeRadeWindow(',
    'function openCwWindow(',
    'function closeCwWindow(',
  ]) {
    assert.ok(app.includes(marker), marker);
  }
  assert.equal((app.match(/^    embedModeOverlay\(overlay\);/gm) || []).length, 5);
  assert.equal((app.match(/^    releaseModeOverlay\(overlay\);/gm) || []).length, 6);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay:not\(\[hidden\]\)/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.cw-window \{[\s\S]*?overflow-y: auto;/);
  assert.match(css, /body\.desktop-shell \.screen\.mode-embedded > \.cw-overlay \.cw-window/);
  assert.match(css, /\.screen\.mode-embedded \{ min-height: min\(78dvh, 820px\);/);
  // Les ouvertures de modes ne verrouillent plus le défilement du corps.
  for (const marker of [
    'async function openRttyWindow()',
    'async function openSstvWindow()',
    'async function openMercuryWindow()',
    'async function openRadeWindow(',
  ]) {
    const fn = block(app, marker);
    assert.doesNotMatch(fn, /classList\.add\('cw-open'\)/, marker);
    assert.match(fn, /embedModeOverlay\(overlay\)/, marker);
  }
  const js8Close = block(app, 'function closeJs8Window(');
  assert.match(js8Close, /overlay\.classList\.remove\('js8-fullscreen'\)/);
  assert.match(js8Close, /document\.body\.classList\.remove\('js8-fullscreen-open'\)/);
  const js8Open = block(app, 'async function openJs8Window()');
  assert.match(js8Open, /overlay\.classList\.add\('js8-fullscreen'\)/);
  assert.match(js8Open, /document\.body\.appendChild\(overlay\)/);
  assert.doesNotMatch(js8Open, /embedModeOverlay\(overlay\)/);
});

test('Chaque mode expose LOG, les macros disponibles et l’AIDE', () => {
  for (const id of ['rttyLogBtn', 'rttyMacrosBtn', 'rttyHelpBtn', 'sstvLogBtn', 'sstvHelpBtn',
    'js8LogBtn', 'js8MacrosBtn', 'js8HelpBtn', 'mercuryLogBtn', 'mercuryMacrosBtn',
    'mercuryHelpBtn', 'radeLogBtn', 'radeHelp']) {
    assert.ok(index.includes(`id="${id}"`), id);
  }
  assert.equal((index.match(/data-mode-macros=/g) || []).length, 4);
  assert.equal((index.match(/data-mode-macros="cw"/g) || []).length, 1);
  assert.equal((index.match(/data-mode-macros="rtty"/g) || []).length, 1);
  assert.equal((index.match(/data-mode-macros="js8"/g) || []).length, 1);
  assert.equal((index.match(/data-mode-macros="mercury"/g) || []).length, 1);
  const helpButtons = (index.match(/class="cw-help" data-mode-help=/g) || []).length;
  assert.equal(helpButtons, 0, 'les AIDE de mode sont désormais dans les barres d’outils');
  assert.match(app, /openMacrosWindow\(button\.dataset\.modeMacros \|\| 'cw'\)/);
  assert.match(app, /openMacrosWindow\(mode = state\.qso\.macroMode\)/);
});

test('AIDE RADE : fenêtre flottante non modale', () => {
  assert.match(index, /<div class="cw-overlay floating-layer" id="radeHelpOverlay" hidden>/);
  assert.match(index, /id="radeHelpOverlay"[\s\S]*?class="cw-window rade-help-window floating-window" role="dialog" aria-modal="false"/);
  const radeHelp = block(app, 'function openRadeHelp()');
  assert.doesNotMatch(radeHelp, /classList\.add\('cw-open'\)/);
  assert.match(radeHelp, /raiseFloatingWindow/);
  assert.match(css, /#radeHelpOverlay \.rade-help-window \{[\s\S]*?width: min\(900px, 94vw\);/);
});

test('Les sous-fenêtres CQ et REPORTER ne laissent pas le corps verrouillé', () => {
  const cq = block(app, 'function closeCqWindow()');
  assert.match(cq, /classList\.remove\('cw-open'\)/);
  const reporter = block(app, 'async function closeReporterWindow()');
  assert.match(reporter, /classList\.remove\('cw-open'\)/);
  assert.doesNotMatch(reporter, /if \(!state\.rade\.open\)/);
});
