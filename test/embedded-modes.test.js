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
  const tail = source.slice(start + startMarker.length);
  const next = tail.search(/\n  (?:async )?function /);
  return next < 0 ? source.slice(start) : source.slice(start, start + startMarker.length + next);
}

test('CW, RTTY, JS8, SSTV, Mercury et RADE s’affichent dans l’écran principal', () => {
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
    'function openCwWindow()',
    'function closeCwWindow(',
  ]) {
    assert.ok(app.includes(marker), marker);
  }
  // Tous les modes sont désormais dans l'écran principal.
  assert.equal((app.match(/^    embedModeOverlay\(overlay\);/gm) || []).length, 0);
  assert.equal((app.match(/^    releaseModeOverlay\(overlay\);/gm) || []).length, 0);
  assert.match(index, /id="cwIntegrated"/);
  assert.match(index, /id="modeIntegrated"/);
  for (const id of ['modeIntVfoSlot', 'modeIntVfoB', 'modeIntStateSlot', 'modeIntCloseSlot', 'modeIntScopeSlot', 'modeIntSoftkeysSlot', 'modeIntControls', 'modeIntWork', 'modeBarS', 'modeBarPO', 'modeBarALC']) {
    assert.ok(index.includes(`id="${id}"`), id);
  }
  assert.match(app, /function enterCwIntegrated\(\)/);
  assert.match(app, /function enterModeIntegrated\(mode\)/);
  assert.match(app, /function leaveModeIntegrated\(mode/);
  assert.match(app, /updateModeIntegratedHeader/);
  assert.match(css, /\.screen\.cw-integrated \.screen-main \{ display: none; \}/);
  assert.match(css, /\.screen\.mode-integrated \.screen-main \{ display: none; \}/);
  for (const [mode, marker] of [
    ['rtty', 'async function openRttyWindow()'],
    ['js8', 'async function openJs8Window()'],
    ['sstv', 'async function openSstvWindow()'],
    ['mercury', 'async function openMercuryWindow()'],
    ['rade', 'async function openRadeWindow('],
  ]) {
    const fn = block(app, marker);
    assert.doesNotMatch(fn, /embedModeOverlay\(overlay\)/, marker);
    assert.match(fn, new RegExp(`enterModeIntegrated\\('${mode}'\\)`), marker);
    assert.doesNotMatch(fn, /classList\.add\('cw-open'\)/, marker);
  }
  for (const [mode, marker] of [
    ['rtty', 'function closeRttyWindow('],
    ['js8', 'function closeJs8Window('],
    ['sstv', 'function closeSstvWindow('],
    ['mercury', 'function closeMercuryWindow('],
    ['rade', 'function closeRadeWindow('],
  ]) {
    const fn = block(app, marker);
    assert.doesNotMatch(fn, /releaseModeOverlay\(overlay\)/, marker);
    assert.match(fn, new RegExp(`leaveModeIntegrated\\('${mode}'\\)`), marker);
  }
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay:not\(\[hidden\]\)/);
  assert.match(css, /\.screen\.mode-embedded > \.cw-overlay \.cw-window \{[\s\S]*?overflow-y: auto;/);
  assert.match(css, /body\.desktop-shell \.screen\.mode-embedded > \.cw-overlay \.cw-window/);
  assert.match(css, /\.screen\.mode-embedded \{ min-height: min\(78dvh, 820px\);/);
});

test('Les modes intégrés conservent leurs références et leurs spectres dédiés restent éteints', () => {
  const match = app.match(/const MODE_INTEGRATION = \{([\s\S]*?)\n  \};/);
  assert.ok(match, 'configuration MODE_INTEGRATION');
  const config = match[1];
  for (const mode of ['rtty', 'js8', 'sstv', 'mercury']) {
    assert.match(config, new RegExp(`\\n    ${mode}: \\{`), mode);
    if (mode !== 'mercury') assert.match(app, new RegExp(`state\\.${mode}\\.open && state\\.modeIntegrated !== '${mode}'`), mode);
  }
  assert.match(app, /state\.modeIntegrationRefs = \{/);
  assert.match(app, /const refs = state\.modeIntegrationRefs;/);
  assert.match(app, /function renderModeIntegratedMeters/);
  assert.match(css, /#modeIntegrated \.cw-int-work \{ overflow: auto; \}/);
  assert.match(css, /#modeIntegrated \.cw-int-work > \.js8-columns/);
  assert.match(css, /#modeIntegrated \.cw-int-work > \.sstv-columns/);
  assert.match(css, /#modeIntegrated \.cw-int-work > \.mercury-grid/);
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

test('Les modes sont compactés sans défilement de mise en page', () => {
  for (const id of ['cwIntFilterSlot', 'cwIntActions', 'modeIntFilterSlot', 'modeIntActions']) {
    assert.ok(index.includes(`id="${id}"`), id);
  }
  assert.match(app, /#modeIntFilterSlot/);
  assert.match(app, /#cwIntFilterSlot/);
  assert.match(app, /#modeIntActions/);
  assert.match(app, /#cwIntActions/);
  assert.match(css, /#cwIntegrated \{\s*grid-template-rows: 46px 64px 18px 24px minmax\(0, 1fr\);/);
  assert.match(css, /#modeIntegrated \{\s*grid-template-rows: 46px 64px 18px minmax\(0, 1fr\);/);
  assert.match(css, /#modeIntegrated \.cw-int-work > \.sstv-columns \{ grid-template-columns: 1fr 1fr; \}/);
  assert.match(css, /#modeIntegrated \.cw-int-work \{ overflow: hidden; \}/);
  assert.match(css, /#modeIntegrated \.sstv-image-card,\n#modeIntegrated \.sstv-tx-card \{ overflow: hidden; \}/);
  assert.match(css, /#modeIntegrated \.rade-freq-list \{[^}]*display: grid;[^}]*grid-template-columns: repeat\(4/);
  assert.match(app, /function updateRadeIntegratedTitle/);
  assert.match(app, /setText\('modeIntTitle', v2 \? 'RADEv2' : 'RADEv1'\)/);
  assert.match(app, /enterModeIntegrated\('rade'\)/);
  assert.match(app, /leaveModeIntegrated\('rade'\)/);
});
