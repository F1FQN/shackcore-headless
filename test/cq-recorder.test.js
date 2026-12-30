'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const html = read('public/index.html');
const app = read('public/app.js');

function loadCatalog(lang) {
  const source = read(`public/i18n.${lang}.js`);
  const context = { window: {} };
  vm.runInNewContext(source, context);
  return context.window[`SHACKCORE_I18N_${lang.toUpperCase()}`];
}

test('CQ RADE : l’enregistrement micro et ses contrôles sont déclarés', () => {
  assert.match(html, /id="cqRecordCq"/);
  assert.match(html, /id="cqRecordLabel"/);
  assert.match(html, /id="cqRecordState"/);
  assert.match(html, /class="btn small primary recorder-key" id="cqRecordCq"/);
  assert.match(app, /const CQ_RECORD_MAX_SECONDS = 45;/);
  assert.match(app, /cqRec: \{ phase: 'idle'/);
  assert.match(app, /navigator\.mediaDevices\?\.getUserMedia/);
  assert.match(app, /new MediaRecorder\(stream, options\)/);
  assert.match(app, /fetch\('\/api\/recorder\/convert'/);
  assert.match(app, /async function commitRadeCq/);
});

test('CQ RADE : le bouton KEYER est directement visible dans la fenêtre RADE', () => {
  assert.match(html, /id="radeKeyer"/);
  assert.match(html, /id="radeKeyer"[^>]*>KEYER</);
  assert.match(app, /\$\('#radeKeyer'\)\?\.addEventListener\('click'/);
  assert.match(app, /keyerBtn\.disabled = ptt \|\| cqActive \|\| state\.cqRec\.phase !== 'idle'/);
  assert.match(app, /#radeMessage, #radeKeyer, #cqRecordCq/);
});

test('CQ RADE : l’enregistrement est limité à 45 secondes et s’arrête seul', () => {
  assert.match(app, /CQ_RECORD_MAX_SECONDS \* 1000 - CQ_RECORD_STOP_MARGIN_MS/);
  assert.match(app, /setInterval\(updateCqRecordingClock, 200\)/);
  assert.match(app, /setCqRecordStatus\(`REC \$\{formatCqRecordClock\(elapsed\)\} \/ \$\{formatCqRecordClock\(CQ_RECORD_MAX_SECONDS\)\}`/);
});

test('CQ RADE : enregistrer ne diffuse pas immédiatement le message', () => {
  const start = app.indexOf('async function finalizeCqRecording()');
  const end = app.indexOf('function failCqRecording', start);
  assert.ok(start >= 0 && end > start, 'finalizeCqRecording introuvable');
  const body = app.slice(start, end);
  assert.match(body, /commitRadeCq\(\{ name, type: 'audio\/mpeg', bytes, duration, buffer: null, upload: true \}\)/);
  assert.doesNotMatch(body, /startRadeCq|playLoadedCq/);
});

test('CQ RADE : la lecture et le chargement sont bloqués pendant l’enregistrement', () => {
  assert.match(app, /async function loadRadeCq\(file, \{ upload = true \} = \{\}\) \{\n    if \(state\.cqRec\.phase !== 'idle'\) return;/);
  assert.match(app, /async function playLoadedCq\(\) \{\n    if \(state\.cqRec\.phase !== 'idle'\) return;/);
  assert.match(app, /async function chooseCqUrl\(name, url\) \{\n    if \(state\.cqRec\.phase !== 'idle'\) return;/);
  const close = app.slice(app.indexOf('function closeCqWindow()'), app.indexOf('async function chooseCqUrl'));
  assert.match(close, /abortCqRecording\(\)/);
});

test('CQ RADE : le bouton d’enregistrement est désactivé pour le profil SWL', () => {
  assert.match(app, /disableGuestSelector\('#radeCq, #radeCqPick, #radeMessage, #radeKeyer, #cqRecordCq'\)/);
});

test('CQ RADE : les libellés du voice keyer sont traduits dans les cinq langues', () => {
  const keys = [
    'ENREGISTRER CQ',
    'Enregistrer un CQ au microphone (45 s max)',
    'CONVERSION…',
    'CQ vocal enregistré.',
    'Ouvrir le keyer CQ',
    'LOG, keyer, aide et version',
  ];
  for (const lang of ['en', 'es', 'it', 'pt']) {
    const catalog = loadCatalog(lang);
    for (const key of keys) {
      assert.ok(
        catalog.map && Object.prototype.hasOwnProperty.call(catalog.map, key),
        `${lang} : traduction manquante pour « ${key} »`,
      );
    }
  }
});
