'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const html = read('public/index.html');
const app = read('public/app.js');
const css = read('public/styles.css');

test('CW : le second décodeur divise la réception en deux volets égaux', () => {
  assert.match(html, /id="cwDecodeSplit"[\s\S]*?id="cwDecoded"[\s\S]*?id="cwMultiPanel"[\s\S]*?id="cwDecoded2"/);
  assert.match(css, /\.cw-decode-split \{ flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column;/);
  assert.match(css, /\.cw-decode-split > \.cw-decoded \{ flex: 1 1 0;/);
  assert.match(css, /\.cw-decode-split > \.cw-decoded-second \{ flex: 1 1 0;/);
  assert.match(css, /#cwMultiPanel\[hidden\] \+ #cwDecoded2 \{ display: none; \}/);
  assert.match(app, /const second = \$\('#cwDecoded2'\);\s*if \(second\) second\.hidden = !m\.enabled;/);
});

test('SSTV : clic sur l’image reçue ouvre l’aperçu libre et agrandi', () => {
  assert.match(html, /id="sstvPreviewNav"/);
  assert.match(html, /id="sstvRxCanvas"[^>]*title="Cliquer pour afficher l’image en grand"/);
  assert.match(app, /\$\('#sstvRxCanvas'\)\?\.addEventListener\('click', openSstvRxPreview\)/);
  assert.match(app, /function openSstvRxPreview\(\)/);
  assert.match(app, /function updateSstvRxPreview\(\)/);
  assert.match(app, /function scheduleSstvRxPreviewUpdate\(\)/);
  assert.match(app, /state\.sstv\.rxComplete = false;/);
  assert.match(app, /state\.sstv\.rxComplete = complete;/);
  assert.match(app, /image\.src = canvas\.toDataURL\('image\/png'\)/);
  assert.match(app, /state\.sstv\.previewMode = 'rx'/);
  assert.match(app, /state\.sstv\.previewMode === 'rx' && e\.key === 'Escape'/);
});

test('Les sous-fenêtres restent dans le mode intégré visible ; l’aperçu RX est libre', () => {
  assert.match(app, /if \(host\.hidden \|\| host\.getClientRects\(\)\.length === 0\) \{/);
  assert.match(app, /target = document\.querySelector\('#modeIntegrated:not\(\[hidden\]\), #cwIntegrated:not\(\[hidden\]\)'\)/);
  assert.match(app, /if \(overlay\.parentElement !== document\.body\) document\.body\.appendChild\(overlay\);/);
  assert.match(app, /overlay\.classList\.remove\('contained-layer'\);/);
});

test('Les nouvelles chaînes SSTV existent dans les quatre langues', () => {
  for (const lang of ['en', 'es', 'it', 'pt']) {
    const catalog = read(`public/i18n.${lang}.js`);
    for (const key of ['RÉCEPTION EN COURS', 'Image en cours de réception', 'Cliquer pour afficher l’image en grand', 'Image SSTV reçue — cliquer pour agrandir', 'VOIX NUMÉRIQUE · RADE V2']) {
      assert.match(catalog, new RegExp(`"${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}":"`), `${lang}: ${key}`);
    }
    assert.match(catalog, /Il y a|Image being received|Imagen en recepción|Immagine in ricezione|Imagem em receção/);
  }
});
