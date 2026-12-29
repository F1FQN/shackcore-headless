'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DEFAULTS, loadConfig } = require('../lib/config');
const { HamlibRig } = require('../lib/hamlib-rig');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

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

test('SPECTRUM est un softkey à trois états et remplace MÉMOIRES', () => {
  assert.match(html, /id="spectrumModeBtn"[^>]*data-screen-action="spectrumMode"/);
  assert.match(html, /<span class="softkey-span-main">SPECTRUM<\/span>/);
  assert.match(html, /id="spectrumModeValue">FIX<\/span>/);
  assert.match(html, /data-screen-action="spectrumMode"/);
  assert.doesNotMatch(html, /<button data-open-settings="memo">MÉMOIRES<\/button>/);
  assert.match(html, /<button class="key mem-key" data-action="openMemory">MÉMOIRES<\/button>/);
  assert.match(css, /\.softkey-spectrum \.softkey-span-value/);
  assert.match(css, /\.key\.mem-key/);
  const btn = html.slice(html.indexOf('id="spectrumModeBtn"'), html.indexOf('</button>', html.indexOf('id="spectrumModeBtn"')));
  assert.match(btn, /SPECTRUM/);
  assert.match(btn, /FIX/);
});

test('L’état SPECTRUM suit HOLD, le mode radio puis la configuration', () => {
  const fn = new Function('state', `${functionSource('scopeModeFromSnapshot')}; return scopeModeFromSnapshot;`)({});
  assert.equal(fn({ scope: { hold: true, mode: 'CENTER' } }), 'HOLD');
  assert.equal(fn({ scope: { hold: false, mode: 'FIXED' } }), 'FIX');
  assert.equal(fn({ scope: { hold: false, mode: 'CENTER' } }), 'CENTER');
  assert.equal(fn({ scope: { hold: false, mode: 'CENTER_SCROLL' } }), 'CENTER');
  assert.equal(fn({ scope: { hold: false, mode: 'FIXED_SCROLL' } }), 'FIX');
  assert.equal(fn({ scope: { hold: false, modeSetting: 'CENTER' } }), 'CENTER');
  assert.equal(fn({ scope: { hold: false, modeSetting: 'FIX' } }), 'FIX');
  assert.equal(fn({ scope: {} }), 'FIX');
});

test('Le cycle SPECTRUM est FIX → CENTER → HOLD → FIX', () => {
  const next = new Function(`${functionSource('nextScopeMode')}; return nextScopeMode;`)();
  assert.deepEqual(next('FIX'), { label: 'CENTER', payload: { mode: 'CENTER', hold: false } });
  assert.deepEqual(next('CENTER'), { label: 'HOLD', payload: { hold: true } });
  assert.deepEqual(next('HOLD'), { label: 'FIX', payload: { mode: 'FIX', hold: false } });
  assert.deepEqual(next('CENTER', '60m'), { label: 'HOLD', payload: { hold: true } });
  assert.deepEqual(next('HOLD', '60m'), { label: 'CENTER', payload: { hold: false } });
  assert.deepEqual(next('FIX', '60m'), { label: 'HOLD', payload: { hold: true } });
  assert.match(app, /nextScopeMode\(current, currentBandName\(S\)\)/);
  assert.match(app, /if \(a === 'spectrumMode'\) cycleScopeMode\(\);/);
});

test('Le mode scope par défaut est FIX et est envoyé à Hamlib', async () => {
  assert.equal(DEFAULTS.scope.mode, 'FIX');
  const rig = new HamlibRig(loadConfig());
  rig.connected = true;
  const cmds = [];
  rig.setCmd = async (cmd) => { cmds.push(cmd); return { ok: true }; };
  rig.scope.modeSetting = 'FIX';
  await rig._applyScopeSettings();
  assert.ok(cmds.includes('L SPECTRUM_MODE 2'));
  cmds.length = 0;
  rig.scope.modeSetting = 'CENTER';
  await rig._applyScopeSettings();
  assert.ok(cmds.includes('L SPECTRUM_MODE 1'));
  cmds.length = 0;
  await rig.setScope({ mode: 'CENTER' });
  assert.equal(rig.scope.modeSetting, 'CENTER');
  assert.ok(cmds.includes('L SPECTRUM_MODE 1'));
  cmds.length = 0;
  await rig.setScope({ mode: 'FIX' });
  assert.equal(rig.scope.modeSetting, 'FIX');
  assert.ok(cmds.includes('L SPECTRUM_MODE 2'));
});

test('Le mode scope est normalisé et le choix FIX/CENTER est sauvegardé', () => {
  assert.match(server, /mode: String\(s\.mode \|\| 'FIX'\)\.toUpperCase\(\) === 'CENTER' \? 'CENTER' : 'FIX'/);
  assert.match(server, /if \(action === 'setScope' && result\?\.ok !== false\)/);
  assert.match(server, /if \(payload\.mode !== undefined\)/);
  assert.match(server, /config\.scope\.mode = mode; changed = true;/);
  assert.match(server, /if \(changed\) \{\s*\n\s*saveConfig\(config\);/);
  const configText = fs.readFileSync(path.join(root, 'lib/config.js'), 'utf8');
  assert.match(configText, /config\.scope\.mode = String\(config\.scope\.mode \|\| 'FIX'\)\.toUpperCase\(\) === 'CENTER' \? 'CENTER' : 'FIX';/);
});

test('Le marqueur est centré en CENTER et suit le VFO en FIX', () => {
  const fn = new Function('state', `${functionSource('scopeMarkerFrequency')}; return scopeMarkerFrequency;`)({});
  assert.equal(fn({ scope: { mode: 'CENTER' }, radio: { freq: 7_167_100 } }, 7_168_600), 7_168_600);
  assert.equal(fn({ scope: { mode: 'FIXED' }, radio: { freq: 7_167_100 } }, 7_100_000), 7_167_100);
  assert.equal(fn({ scope: { mode: 'CENTER', hold: true }, radio: { freq: 7_167_100 } }, 7_168_600), 7_168_600);
  const fnOptimistic = new Function('state', `${functionSource('scopeMarkerFrequency')}; return scopeMarkerFrequency;`)({ displayFreq: 7_166_000 });
  assert.equal(fnOptimistic({ scope: { mode: 'FIXED' }, radio: { freq: 7_167_100 } }, 7_100_000), 7_166_000);
  assert.match(app, /const vfoHz = scopeMarkerFrequency\(S, center\);/);
  assert.match(app, /const vfoX = xFor\(vfoHz\);/);
  assert.match(app, /const vfoInView = vfoHz >= center - span \/ 2 && vfoHz <= center \+ span \/ 2;/);
  assert.match(app, /ctx\.fillRect\(vfoX - bwPx \/ 2, 0, bwPx, specH\);/);
  assert.match(app, /ctx\.moveTo\(Math\.round\(vfoX\) \+ \.5, 0\);/);
  assert.match(app, /ctx\.fillText\(vfoX < 0 \? '<<' : '>>'/);
  assert.match(app, /S\.scope\?\.mode \|\| '', S\.scope\?\.modeSetting \|\| '',\s*\n\s*S\.scope\?\.displayMode \|\| '',\s*\n\s*S\.scope\?\.spectrum3d \? 1 : 0,\s*\n\s*Number\(S\.radio\?\.freq\) \|\| 0,/);
});

test('Le changement de mode vide l’historique du waterfall et le rendu est relancé', () => {
  assert.match(app, /const scopeMode = String\(S\.scope\.mode \|\| S\.scope\.modeSetting \|\| ''\);/);
  assert.match(app, /if \(centerChanged \|\| sc\.lastSpan !== S\.scope\.span \|\| scopeMode !== sc\.lastMode\)/);
  assert.match(app, /updateScopeModeUi\(S\);/);
});

test('Sur 60 m le scope passe automatiquement en CENTER et le FIX est restauré en sortant', async () => {
  const rig = new HamlibRig(loadConfig());
  rig.connected = true;
  rig.scope.modeSetting = 'FIX';
  rig.radio.vfo = 'A';
  rig.radio.freqA = 7_100_000;
  const cmds = [];
  rig.setCmd = async (cmd) => { cmds.push(cmd); return { ok: true }; };

  await rig._applyScopeSettings();
  assert.ok(cmds.includes('L SPECTRUM_MODE 2'), 'hors 60 m, FIX doit être appliqué');

  rig.radio.freqA = 5_354_500;
  cmds.length = 0;
  await rig._applyScopeSettings();
  assert.ok(cmds.includes('L SPECTRUM_MODE 1'), 'sur 60 m, CENTER doit être forcé');

  rig.radio.freqA = 7_100_000;
  cmds.length = 0;
  await rig.setFreq(5_354_500, { autoSideband: false });
  assert.ok(cmds.includes('L SPECTRUM_MODE 1'), 'entrée en 60 m : CENTER');

  cmds.length = 0;
  await rig.setFreq(7_100_000, { autoSideband: false });
  assert.ok(cmds.includes('L SPECTRUM_MODE 2'), 'sortie de 60 m : FIX restauré');
  assert.equal(rig.scope.modeSetting, 'FIX');
});
