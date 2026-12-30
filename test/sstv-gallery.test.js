'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  isSafeGalleryName, resolveGalleryPath, listGalleryImages, galleryImage, writeGalleryImage, deleteGalleryImage,
} = require('../lib/sstv-gallery');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function pngHeader(width, height) {
  const b = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return Buffer.concat([b, Buffer.from('data')]);
}

test('galerie SSTV : noms et chemins sûrs', () => {
  assert.equal(isSafeGalleryName('sstv-Martin1-20261230-120000.png'), true);
  assert.equal(isSafeGalleryName('../secret.png'), false);
  assert.equal(isSafeGalleryName('sous/dossier.png'), false);
  assert.equal(isSafeGalleryName('..\\secret.png'), false);
  assert.equal(isSafeGalleryName('.cache.png'), false);
  assert.equal(isSafeGalleryName('image.jpg'), false);
  const root = path.join(os.tmpdir(), 'sstv-root');
  assert.equal(resolveGalleryPath(root, 'ok.png'), path.join(root, 'ok.png'));
  assert.equal(resolveGalleryPath(root, '../ok.png'), null);
  assert.equal(resolveGalleryPath(root, 'a/b.png'), null);
});

test('galerie SSTV : liste, dimensions, tri et filtre de session', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sstv-gallery-'));
  try {
    fs.writeFileSync(path.join(dir, 'sstv-Martin1-20261230-120000.png'), pngHeader(640, 496));
    fs.writeFileSync(path.join(dir, 'sstv-PD120-20261230-120010.png'), pngHeader(320, 256));
    fs.writeFileSync(path.join(dir, 'note.txt'), 'ignore');
    fs.writeFileSync(path.join(dir, 'break.png'), 'not a png');
    const old = new Date('2026-12-30T10:00:00Z');
    const recent = new Date('2026-12-30T12:00:00Z');
    fs.utimesSync(path.join(dir, 'sstv-Martin1-20261230-120000.png'), old, old);
    fs.utimesSync(path.join(dir, 'sstv-PD120-20261230-120010.png'), recent, recent);
    fs.utimesSync(path.join(dir, 'break.png'), new Date('2026-12-30T09:00:00Z'), new Date('2026-12-30T09:00:00Z'));
    let out = await listGalleryImages(dir);
    assert.equal(out.total, 3);
    assert.equal(out.images[0].name, 'sstv-PD120-20261230-120010.png');
    assert.equal(out.images[0].width, 320);
    assert.equal(out.images[0].height, 256);
    assert.equal(out.images[1].name, 'sstv-Martin1-20261230-120000.png');
    assert.equal(out.images[1].width, 640);
    assert.equal(out.images[1].height, 496);
    assert.equal(out.images[2].name, 'break.png');
    out = await listGalleryImages(dir, { since: Date.parse('2026-12-30T11:00:00Z') });
    assert.equal(out.total, 1);
    assert.equal(out.images[0].name, 'sstv-PD120-20261230-120010.png');
    out = await listGalleryImages(dir, { since: Date.parse('2026-12-30T11:00:00Z'), limit: 1 });
    assert.equal(out.images.length, 1);
    assert.equal(out.total, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('galerie SSTV : accès à un fichier et suppression sécurisée', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sstv-gallery-'));
  try {
    const name = 'sstv-Robot36-20261230-120000.png';
    const file = path.join(dir, name);
    fs.writeFileSync(file, pngHeader(320, 240));
    const since = fs.statSync(file).mtimeMs - 1000;
    assert.ok(await galleryImage(dir, name));
    assert.equal(await galleryImage(dir, name, { since: Date.now() + 60_000 }), null);
    assert.equal(await galleryImage(dir, '../' + name), null);
    assert.ok(await deleteGalleryImage(dir, name));
    assert.equal(fs.existsSync(file), false);
    assert.equal(await deleteGalleryImage(dir, name), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});


test('galerie SSTV : interface, lecture SWL et suppression propriétaire', () => {
  const html = read('public/index.html');
  const app = read('public/app.js');
  const css = read('public/styles.css');
  const server = read('server.js');
  for (const id of ['sstvGalleryBtn', 'sstvGalleryOverlay', 'sstvGalleryGrid', 'sstvPreviewOverlay', 'sstvPreviewImage', 'sstvPreviewDelete']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(app, /function openSstvGallery/);
  assert.match(app, /function refreshSstvGallery/);
  assert.match(app, /function deleteSstvGalleryImage/);
  assert.match(app, /function sstvGalleryFileUrl/);
  assert.match(app, /api\('\/api\/sstv\/gallery'\)/);
  assert.match(app, /del\.hidden = !state\.sstv\.galleryCanDelete/);
  assert.match(app, /data-gallery-delete/);
  assert.match(css, /\.sstv-gallery-grid\s*\{/);
  const guestBlock = server.slice(server.indexOf('function guestApiAllowed'), server.indexOf('const GUEST_COMMAND_ACTIONS'));
  assert.match(guestBlock, /'\/api\/sstv\/gallery', '\/api\/sstv\/gallery\/file'/);
  assert.doesNotMatch(guestBlock, /\/api\/sstv\/gallery\/delete/);
  assert.match(server, /'\/api\/sstv\/gallery', '\/api\/sstv\/gallery\/file'/);
  assert.match(server, /'\/api\/sstv\/gallery\/delete'/);
  assert.match(server, /req\.shackAccess\?\.role !== 'owner'/);
  assert.match(server, /const since = role === 'guest' \? Number\(session\?\.createdAt\)/);
  assert.match(server, /canDelete: role === 'owner'/);
  assert.match(server, /sessionOnly: role === 'guest'/);
});

test('galerie SSTV : ignore et refuse les liens symboliques', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sstv-gallery-'));
  const outside = path.join(os.tmpdir(), `sstv-outside-${process.pid}.png`);
  fs.writeFileSync(outside, pngHeader(320, 240));
  try {
    fs.symlinkSync(outside, path.join(dir, 'lien.png'));
    const out = await listGalleryImages(dir);
    assert.equal(out.total, 0);
    assert.equal(await galleryImage(dir, 'lien.png'), null);
    assert.equal(await deleteGalleryImage(dir, 'lien.png'), null);
    assert.equal(fs.existsSync(outside), true);
  } finally {
    try { fs.unlinkSync(outside); } catch (_) {}
    fs.rmSync(dir, { recursive: true, force: true });
  }
});


test('galerie SSTV : une sauvegarde manuelle ne remplace jamais une image existante', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sstv-gallery-'));
  try {
    const first = await writeGalleryImage(dir, 'sstv-Martin1-20261230-120000.png', Buffer.from('premier'));
    const second = await writeGalleryImage(dir, 'sstv-Martin1-20261230-120000.png', Buffer.from('second'));
    assert.equal(first.name, 'sstv-Martin1-20261230-120000.png');
    assert.equal(second.name, 'sstv-Martin1-20261230-120000-2.png');
    assert.equal(fs.readFileSync(first.path, 'utf8'), 'premier');
    assert.equal(fs.readFileSync(second.path, 'utf8'), 'second');
    assert.equal(await writeGalleryImage(dir, '../x.png', Buffer.from('x')), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
