'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');

test('Les sous-fenêtres JS8 Inbox, CQ et Reporter sont flottantes et non modales', () => {
  for (const [id, windowClass] of [
    ['js8InboxOverlay', 'js8-inbox-window'],
    ['cqOverlay', 'cq-window'],
    ['reporterOverlay', 'reporter-window'],
  ]) {
    const block = new RegExp(`<div class="cw-overlay floating-layer" id="${id}" hidden>[\\s\\S]*?<section class="cw-window ${windowClass} floating-window" role="dialog" aria-modal="false"[\\s\\S]*?<header class="cw-head" data-floating-drag>`);
    assert.match(index, block, `${id} doit être une fenêtre flottante non modale`);
  }
  assert.doesNotMatch(app, /classList\.add\('cw-open'\)/, "les sous-fenêtres ne doivent plus verrouiller le défilement");
  for (const fn of ['openJs8Inbox', 'openCqWindow', 'openReporterWindow']) {
    const match = app.match(new RegExp(`function ${fn}\\(\\) \\{[\\s\\S]*?\\n  \\}`));
    assert.ok(match, `${fn} introuvable`);
    assert.match(match[0], /raiseFloatingWindow\(overlay\.querySelector\('\.floating-window'\)\)/, `${fn} doit porter la fenêtre au premier plan`);
  }
});

test('Échap ferme la sous-fenêtre sans refermer le mode en dessous', () => {
  assert.match(app, /if \(inbox && !inbox\.hidden\) \{ e\.stopImmediatePropagation\(\); closeJs8Inbox\(\); return; \}/);
  assert.match(app, /if \(state\.reporter\.open\) return;[\s\S]*?if \(state\.radeHelpOpen\)/);
});
