'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('médias : onglet de stockage, import et migration navigateur', () => {
  const html = read('public/index.html');
  const app = read('public/app.js');
  const css = read('public/styles.css');
  const server = read('server.js');
  const launcher = read('headless/launcher.js');
  assert.match(html, /id="settingsMediaTab"/);
  assert.match(html, /data-panel="media"/);
  assert.match(html, /id="mediaImportFile"/);
  assert.match(html, /id="sstvTxOverlay"/);
  assert.match(html, /id="sstvTxGrid"/);
  assert.match(html, /id="sstvTxImport"/);
  assert.match(html, /sstv-tx-library-window floating-window/);
  assert.match(html, /diffusion-library-window floating-window/);
  assert.match(html, /AJOUTER DEPUIS LE PC/);
  assert.match(app, /dragover/);
  assert.match(html, /id="diffusionOverlay"/);
  assert.match(html, /id="diffusionGrid"/);
  assert.match(html, /id="mediaRecordingsList"/);
  assert.match(html, /id="cqFolderHint">CQ\/tx</);
  assert.doesNotMatch(html, /public\/cq/);
  assert.doesNotMatch(app, /showOpenFilePicker|showSaveFilePicker/);
  for (const target of ['recorder', 'cq', 'sstv', 'sstv-tx', 'diffusion']) {
    assert.match(html, new RegExp(`data-media-import="${target}"`), target);
  }
  assert.match(app, /function loadMediaInfo/);
  assert.match(app, /function importMediaFiles/);
  assert.match(app, /api\('\/api\/media\/info'\)/);
  assert.match(app, /\/api\/media\/import\?target=/);
  assert.match(app, /settingsMediaTab/);
  assert.match(app, /migrateLegacyCqToServer/);
  assert.match(app, /rec\.serverMigrated/);
  assert.match(app, /saveRecorderMp3/);
  assert.match(app, /function openSstvTxLibrary/);
  assert.match(app, /function importSstvImage/);
  assert.match(app, /\/api\/sstv\/tx\/files/);
  assert.match(app, /\/api\/sstv\/tx\/file/);
  assert.match(server, /\/api\/sstv\/tx\/files/);
  assert.match(server, /\/api\/sstv\/tx\/file/);
  assert.match(app, /function openDiffusionLibrary/);
  assert.match(app, /function startDiffusionStored/);
  assert.match(app, /function refreshMediaRecordings/);
  assert.match(app, /\/api\/diffusion\/files/);
  assert.match(app, /\/api\/recorder\/files/);
  assert.match(server, /\/api\/diffusion\/files/);
  assert.match(server, /\/api\/recorder\/files/);
  assert.match(app, /state\.config\?\.macros/);
  assert.match(app, /\/api\/config/);
  assert.match(css, /\.media-storage-card\s*\{/);
  assert.match(server, /\/api\/media\/info/);
  assert.match(server, /\/api\/media\/import/);
  assert.match(server, /migrateLegacyMedia\(/);
  assert.match(server, /resolveMediaRoot/);
  assert.match(server, /SHACKCORE_MEDIA_DIR/);
  assert.match(launcher, /portableProfileRoot/);
  assert.match(launcher, /migrateLegacyProfile/);
  assert.match(launcher, /SHACKCORE_MEDIA_DIR/);
});
