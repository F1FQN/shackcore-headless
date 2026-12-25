'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const index = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'styles.css'), 'utf8');

test('LOG / MACROS / AIDE : plus de bouton QSO ni d’onglets', () => {
  assert.doesNotMatch(index, />QSO</);
  assert.doesNotMatch(index, /data-qso-tab/);
  assert.doesNotMatch(index, /JOURNAL &amp; MACROS/);
  assert.doesNotMatch(index, />JOURNAL QSO</);
  assert.match(index, /<h2 id="qsoTitle">LOG<\/h2>/);
  assert.match(index, /<h2 id="macroTitle">MACROS<\/h2>/);
});

test('CW : les trois actions sont dans ÉMISSION CW, justifiées à droite', () => {
  const txStart = index.indexOf('<section class="cw-tx-card">');
  const txEnd = index.indexOf('</section>', txStart);
  const tx = index.slice(txStart, txEnd);
  assert.match(tx, /id="cwLogBtn"[^>]*>LOG<\/button>/);
  assert.match(tx, /id="cwMacrosBtn"[^>]*>MACROS<\/button>/);
  assert.match(tx, /id="cwHelpBtn"[^>]*>AIDE<\/button>/);
  assert.ok(tx.indexOf('id="cwLogBtn"') < tx.indexOf('id="cwMacrosBtn"'));
  assert.ok(tx.indexOf('id="cwMacrosBtn"') < tx.indexOf('id="cwHelpBtn"'));
  assert.match(css, /\.cw-row-actions\s*\{[^}]*margin-left:\s*auto/);
  assert.match(css, /\.cw-macro-tools\s*\{[^}]*display:\s*flex/);
});

test('Fenêtres flottantes : LOG, MACROS et AIDE ne bloquent pas l’écran principal', () => {
  assert.match(index, /<div class="floating-layer" id="qsoModal" hidden>/);
  assert.match(index, /<div class="floating-layer" id="macroModal" hidden>/);
  assert.match(index, /<div class="cw-overlay floating-layer" id="modeHelpOverlay" hidden>/);
  assert.match(index, /id="qsoModal"[\s\S]*?class="modal-card qso-card floating-window" role="dialog" aria-modal="false"/);
  assert.match(index, /id="macroModal"[\s\S]*?class="modal-card macro-card floating-window" role="dialog" aria-modal="false"/);
  assert.match(index, /id="modeHelpOverlay"[\s\S]*?class="cw-window rade-help-window mode-help-window floating-window" role="dialog" aria-modal="false"/);
  assert.match(index, /data-floating-drag/);
  assert.match(css, /\.floating-layer\s*\{[^}]*pointer-events:\s*none/);
  assert.match(css, /\.floating-layer \.floating-window\s*\{[^}]*pointer-events:\s*auto/);
  assert.match(css, /\[data-floating-drag\]\s*\{[^}]*cursor:\s*grab/);
});

test('LOG, MACROS et AIDE : ouverture non modale sans verrouiller la page', () => {
  assert.match(app, /async function openLogWindow\(/);
  assert.match(app, /function openMacrosWindow\(/);
  assert.match(app, /function bindFloatingWindows\(/);
  assert.match(app, /function raiseFloatingWindow\(/);
  assert.match(app, /addEventListener\('pointerdown'/);
  assert.match(app, /openMacrosWindow\(\)/);
  assert.match(app, /state\.qso\.macrosOpen/);
  // L'aide n'ajoute plus le verrou de défilement de la modale.
  const help = app.slice(app.indexOf('function openModeHelp'), app.indexOf('function closeModeHelp'));
  assert.doesNotMatch(help, /classList\.add\('cw-open'\)/);
  assert.match(help, /raiseFloatingWindow/);
});

test('Fenêtres LOG / MACROS / AIDE : plus grandes et polices augmentées', () => {
  assert.match(css, /#qsoModal \.qso-card \{[\s\S]*?width: min\(1120px, 94vw\);[\s\S]*?height: min\(780px, 88dvh\)/);
  assert.match(css, /#macroModal \.macro-card \{[\s\S]*?width: min\(960px, 94vw\);[\s\S]*?height: min\(720px, 88dvh\)/);
  assert.match(css, /#modeHelpOverlay \.mode-help-window \{[\s\S]*?width: min\(900px, 94vw\);[\s\S]*?height: min\(760px, 88dvh\)/);
  assert.match(css, /#qsoModal \.qso-form \.field input \{[^}]*height: 42px;[^}]*font-size: 14px/);
  assert.match(css, /#macroModal \.macro-edit-row input,[\s\S]*?#macroModal \.macro-edit-row textarea \{ font-size: 14px; \}/);
  assert.match(css, /#modeHelpOverlay \.rade-help-body \{[\s\S]*?font-size: 16px;/);
  // Le formulaire LOG et l'éditeur de macros remplissent la hauteur en paysage.
  assert.match(css, /#qsoModal \.qso-grid \{ flex: 1 1 auto; grid-template-rows: auto auto auto auto auto minmax\(112px, 1fr\); \}/);
  assert.match(css, /#macroModal \.macro-edit-row \{ flex: 1 1 0; min-height: 76px; align-items: stretch; \}/);
});
