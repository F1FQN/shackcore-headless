'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  resolveMediaRoot, mediaPaths, ensureMediaTree, legacySstvDir, portableProfileRoot,
  migrateLegacyMedia, migrateLegacyProfile, listAudioFiles, listImageFiles, deleteMediaFile, resolveMediaFile, writeUniqueMediaFile,
} = require('../lib/media-store');

function temp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'shack-media-')); }

test('médias : racine par défaut, environnement, configuration et arborescence', () => {
  const home = path.join(os.tmpdir(), 'home-media-test');
  assert.equal(resolveMediaRoot({ env: {}, config: {}, home }), path.join(home, 'ShackCore'));
  assert.equal(resolveMediaRoot({ env: { SHACKCORE_MEDIA_DIR: '~/Radio/Media' }, config: {}, home }), path.join(home, 'Radio', 'Media'));
  assert.equal(resolveMediaRoot({ env: {}, config: { mediaRoot: path.join(home, 'ConfigMedia') }, home }), path.join(home, 'ConfigMedia'));
  assert.equal(resolveMediaRoot({ env: { SHACKCORE_MEDIA_DIR: '/tmp/env-media' }, config: { mediaRoot: '/tmp/config-media' }, home }), '/tmp/env-media');
  const dir = temp();
  try {
    const tree = ensureMediaTree(dir);
    assert.equal(tree.sstvRx, path.join(dir, 'SSTV', 'rx'));
    assert.equal(tree.sstvTx, path.join(dir, 'SSTV', 'tx'));
    assert.equal(tree.cqTx, path.join(dir, 'CQ', 'tx'));
    assert.equal(tree.recorderRx, path.join(dir, 'RECORDER', 'rx'));
    assert.equal(tree.diffusionTx, path.join(dir, 'DIFFUSION', 'tx'));
    for (const key of ['sstvRx', 'sstvTx', 'radeRx', 'radeTx', 'cqTx', 'recorderRx', 'diffusionTx']) {
      assert.equal(fs.statSync(tree[key]).isDirectory(), true, key);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('médias : migration SSTV et CQ sans suppression des anciens fichiers', () => {
  const root = temp();
  const oldSstv = path.join(root, 'old-sstv');
  const oldCq = path.join(root, 'old-cq');
  const target = path.join(root, 'ShackCore');
  fs.mkdirSync(oldSstv, { recursive: true });
  fs.mkdirSync(oldCq, { recursive: true });
  fs.writeFileSync(path.join(oldSstv, 'sstv-Martin1-20261230-120000.png'), 'image');
  fs.writeFileSync(path.join(oldSstv, 'note.txt'), 'ignore');
  fs.writeFileSync(path.join(oldCq, 'CQ-voice-20261230-120000.mp3'), 'audio');
  fs.writeFileSync(path.join(oldCq, 'lire.txt'), 'ignore');
  try {
    let report = migrateLegacyMedia({ mediaRoot: target, legacySstv: oldSstv, legacyCq: oldCq });
    assert.equal(report.sstv, 1);
    assert.equal(report.cq, 1);
    assert.equal(fs.readFileSync(path.join(target, 'SSTV', 'rx', 'sstv-Martin1-20261230-120000.png'), 'utf8'), 'image');
    assert.equal(fs.readFileSync(path.join(target, 'CQ', 'tx', 'CQ-voice-20261230-120000.mp3'), 'utf8'), 'audio');
    assert.equal(fs.existsSync(path.join(oldSstv, 'sstv-Martin1-20261230-120000.png')), true);
    assert.equal(fs.existsSync(path.join(oldCq, 'CQ-voice-20261230-120000.mp3')), true);
    report = migrateLegacyMedia({ mediaRoot: target, legacySstv: oldSstv, legacyCq: oldCq });
    assert.equal(report.sstv, 0);
    assert.equal(report.cq, 0);
    // Une image supprimée du nouveau dossier ne doit pas revenir depuis
    // l'ancien emplacement au prochain démarrage.
    fs.unlinkSync(path.join(target, 'SSTV', 'rx', 'sstv-Martin1-20261230-120000.png'));
    report = migrateLegacyMedia({ mediaRoot: target, legacySstv: oldSstv, legacyCq: oldCq });
    assert.equal(report.sstv, 0);
    assert.equal(fs.existsSync(path.join(target, 'SSTV', 'rx', 'sstv-Martin1-20261230-120000.png')), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('médias : migration du profil vers la clé USB', () => {
  const root = temp();
  const oldData = path.join(root, 'old-data');
  const newData = path.join(root, 'ShackCore', 'config');
  fs.mkdirSync(oldData, { recursive: true });
  fs.writeFileSync(path.join(oldData, 'config.json'), '{"language":"fr"}');
  fs.writeFileSync(path.join(oldData, 'auth-state.json'), '{}');
  fs.writeFileSync(path.join(oldData, 'qso-log.json'), '[]');
  fs.writeFileSync(path.join(oldData, 'server.pid'), '123');
  fs.writeFileSync(path.join(oldData, 'server.log'), 'log');
  fs.mkdirSync(path.join(oldData, 'tls'));
  fs.writeFileSync(path.join(oldData, 'tls', 'cert.pem'), 'cert');
  try {
    assert.equal(migrateLegacyProfile({ targetDataDir: newData, legacyDataDir: oldData }), true);
    assert.equal(fs.readFileSync(path.join(newData, 'config.json'), 'utf8'), '{"language":"fr"}');
    assert.equal(fs.readFileSync(path.join(newData, 'auth-state.json'), 'utf8'), '{}');
    assert.equal(fs.existsSync(path.join(newData, 'tls', 'cert.pem')), true);
    assert.equal(fs.existsSync(path.join(newData, 'server.pid')), false);
    assert.equal(fs.existsSync(path.join(newData, 'server.log')), false);
    // Un second passage ne remplace rien.
    fs.writeFileSync(path.join(oldData, 'config.json'), '{"language":"en"}');
    assert.equal(migrateLegacyProfile({ targetDataDir: newData, legacyDataDir: oldData }), false);
    assert.equal(fs.readFileSync(path.join(newData, 'config.json'), 'utf8'), '{"language":"fr"}');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('médias : mode portable par dossier ShackCore, marqueur ou variable explicite', () => {
  const root = temp();
  try {
    const portableDir = path.join(root, 'ShackCore');
    fs.mkdirSync(portableDir);
    const appImage = path.join(portableDir, 'ShackCore_Headless.AppImage');
    assert.equal(portableProfileRoot({ env: { APPIMAGE: appImage }, home: root }), portableDir);
    const otherDir = path.join(root, 'USB');
    fs.mkdirSync(otherDir);
    const otherImage = path.join(otherDir, 'ShackCore.AppImage');
    assert.equal(portableProfileRoot({ env: { APPIMAGE: otherImage }, home: root }), '');
    fs.writeFileSync(path.join(otherDir, 'ShackCore.portable'), '');
    assert.equal(portableProfileRoot({ env: { APPIMAGE: otherImage }, home: root }), path.join(otherDir, 'ShackCore'));
    assert.equal(portableProfileRoot({ env: { SHACKCORE_PORTABLE_DIR: path.join(root, 'Explicite') }, home: root }), path.join(root, 'Explicite'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('médias : ancien dossier SSTV, lecture audio et noms sans écrasement', async () => {
  const root = temp();
  try {
    assert.equal(legacySstvDir({ env: {}, platform: 'linux', home: root }), path.join(root, 'Images', 'ShackCore-SSTV'));
    assert.equal(legacySstvDir({ env: {}, platform: 'win32', home: root }), path.join(root, 'Pictures', 'ShackCore-SSTV'));
    assert.equal(legacySstvDir({ env: { SHACKCORE_SSTV_DIR: '~/Radio/SSTV' }, platform: 'linux', home: root }), path.join(root, 'Radio', 'SSTV'));
    fs.writeFileSync(path.join(root, 'a.mp3'), 'audio');
    fs.writeFileSync(path.join(root, 'b.wav'), 'audio');
    fs.writeFileSync(path.join(root, 'ignore.png'), 'image');
    const list = await listAudioFiles(root);
    assert.deepEqual(list.files.map((f) => f.name).sort(), ['a.mp3', 'b.wav']);
    assert.ok(await resolveMediaFile(root, 'a.mp3'));
    assert.equal(await resolveMediaFile(root, '../a.mp3'), null);
    const first = await writeUniqueMediaFile(root, 'c.mp3', Buffer.from('new'));
    const second = await writeUniqueMediaFile(root, 'c.mp3', Buffer.from('new2'));
    assert.equal(first.name, 'c.mp3');
    assert.equal(second.name, 'c-2.mp3');
    assert.equal(fs.readFileSync(path.join(root, 'a.mp3'), 'utf8'), 'audio');
    assert.equal(fs.readFileSync(path.join(root, 'c-2.mp3'), 'utf8'), 'new2');
    assert.equal(await writeUniqueMediaFile(root, '../x.mp3', Buffer.from('x')), null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('médias : images TX listées, servies et supprimées', async () => {
  const root = temp();
  try {
    fs.writeFileSync(path.join(root, 'sstv-test.png'), 'png');
    fs.writeFileSync(path.join(root, 'sstv-test.jpg'), 'jpg');
    fs.writeFileSync(path.join(root, 'sstv-test.webp'), 'webp');
    fs.writeFileSync(path.join(root, 'ignore.txt'), 'txt');
    const list = await listImageFiles(root);
    assert.deepEqual(list.images.map((i) => i.name).sort(), ['sstv-test.jpg', 'sstv-test.png', 'sstv-test.webp']);
    assert.equal(list.total, 3);
    const png = list.images.find((i) => i.name === 'sstv-test.png');
    assert.equal(png.type, 'image/png');
    const deleted = await deleteMediaFile(root, 'sstv-test.jpg', /\.(png|jpe?g|webp)$/i);
    assert.equal(deleted.name, 'sstv-test.jpg');
    assert.equal(fs.existsSync(path.join(root, 'sstv-test.jpg')), false);
    assert.equal(await deleteMediaFile(root, '../sstv-test.png', /\.[a-z]+$/i), null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
