'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function cookieOf(res) {
  const raw = res.headers.get('set-cookie') || '';
  const match = raw.match(/shackcore_auth=([^;]+)/);
  return match ? match[1] : '';
}

async function request(base, pathname, options = {}) {
  const headers = {};
  if (options.tab) headers['X-ShackCore-Tab'] = options.tab;
  if (options.cookie) headers.Cookie = `shackcore_auth=${options.cookie}`;
  if (options.fileName) headers['X-File-Name'] = encodeURIComponent(options.fileName);
  if (options.body !== undefined && !Buffer.isBuffer(options.body)) headers['Content-Type'] = 'application/json';
  if (Buffer.isBuffer(options.body)) headers['Content-Type'] = options.contentType || 'application/octet-stream';
  const res = await fetch(base + pathname, {
    method: options.method || (options.body === undefined ? 'GET' : 'POST'),
    headers,
    body: options.body === undefined ? undefined : (Buffer.isBuffer(options.body) ? options.body : JSON.stringify(options.body)),
    cache: 'no-store',
  });
  if (options.binary) {
    return { status: res.status, headers: res.headers, buffer: Buffer.from(await res.arrayBuffer()), cookie: cookieOf(res) };
  }
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch (_) {}
  return { status: res.status, data, headers: res.headers, cookie: cookieOf(res) };
}

function pngHeader(width, height) {
  const b = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return Buffer.concat([b, Buffer.from('data')]);
}

test('API médias : migration SSTV, CQ serveur et enregistrements MP3', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shack-media-api-'));
  const mediaRoot = path.join(dir, 'ShackCore');
  const legacySstv = path.join(dir, 'legacy-sstv');
  fs.mkdirSync(legacySstv, { recursive: true });
  fs.writeFileSync(path.join(legacySstv, 'sstv-Martin1-20261230-120000.png'), pngHeader(640, 496));
  const port = await freePort();
  const configFile = path.join(dir, 'config.json');
  fs.writeFileSync(configFile, JSON.stringify({
    language: 'fr',
    station: { callsign: 'F1FQN', operator: 'Patrick', nationality: 'Français', country: 'France', timezone: 'Europe/Paris', qra: 'JN25KT' },
    setupComplete: true,
    rig: { mode: 'external', model: 3073, port: '/dev/ttyUSB0', tcpHost: '127.0.0.1', tcpPort: 4599, baud: 115200, civAddr: 148 },
    scope: {}, filters: {}, ui: {}, audio: {},
  }), { mode: 0o600 });
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      SHACKCORE_HTTPS_PORT: '0',
      SHACKCORE_CONFIG: configFile,
      SHACKCORE_AUTH_STATE: path.join(dir, 'auth-state.json'),
      SHACKCORE_AUTH_LOG: path.join(dir, 'connections.log'),
      SHACKCORE_MEDIA_DIR: mediaRoot,
      SHACKCORE_SSTV_DIR: legacySstv,
    },
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  t.after(async () => {
    child.kill('SIGTERM');
    await Promise.race([new Promise((r) => child.once('exit', r)), sleep(1500)]);
    if (!child.killed) child.kill('SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try { const res = await fetch(base + '/'); if (res.ok) { ready = true; break; } } catch (_) {}
    await sleep(100);
  }
  assert.equal(ready, true, 'serveur de test disponible');

  const login = await request(base, '/api/auth/session', { tab: 'owner-media', body: {} });
  assert.equal(login.status, 200);
  assert.equal(login.data.role, 'owner');
  const cookie = login.cookie;

  const gallery = await request(base, '/api/sstv/gallery', { tab: 'owner-media', cookie });
  assert.equal(gallery.status, 200);
  assert.equal(gallery.data.total, 1);
  assert.equal(gallery.data.images[0].name, 'sstv-Martin1-20261230-120000.png');
  assert.equal(fs.existsSync(path.join(mediaRoot, 'SSTV', 'rx', 'sstv-Martin1-20261230-120000.png')), true);

  const cqBody = Buffer.alloc(200, 0x42);
  const cq1 = await request(base, '/api/cq/save', {
    tab: 'owner-media', cookie, fileName: 'CQ-voice-test.mp3', contentType: 'audio/mpeg', body: cqBody,
  });
  assert.equal(cq1.status, 200);
  assert.equal(cq1.data.name, 'CQ-voice-test.mp3');
  const cq2 = await request(base, '/api/cq/save', {
    tab: 'owner-media', cookie, fileName: 'CQ-voice-test.mp3', contentType: 'audio/mpeg', body: cqBody,
  });
  assert.equal(cq2.status, 200);
  assert.equal(cq2.data.name, 'CQ-voice-test-2.mp3');
  const cqList = await request(base, '/api/cq/files', { tab: 'owner-media', cookie });
  assert.equal(cqList.status, 200);
  assert.equal(cqList.data.total, 2);
  assert.match(cqList.data.files[0].url, /^\/api\/cq\/file\?/);
  const cqFile = await request(base, '/api/cq/file?name=CQ-voice-test.mp3', { tab: 'owner-media', cookie, binary: true });
  assert.equal(cqFile.status, 200);
  assert.equal(cqFile.headers.get('content-type'), 'audio/mpeg');
  assert.equal(cqFile.buffer.length, 200);

  const mp3Body = Buffer.alloc(500, 0x43);
  const rec1 = await request(base, '/api/recorder/save', {
    tab: 'owner-media', cookie, fileName: 'ShackCore_2026-12-30_12-00-00.mp3', contentType: 'audio/mpeg', body: mp3Body,
  });
  assert.equal(rec1.status, 200);
  assert.equal(rec1.data.name, 'ShackCore_2026-12-30_12-00-00.mp3');
  assert.equal(fs.existsSync(path.join(mediaRoot, 'RECORDER', 'rx', rec1.data.name)), true);
  const rec2 = await request(base, '/api/recorder/save', {
    tab: 'owner-media', cookie, fileName: 'ShackCore_2026-12-30_12-00-00.mp3', contentType: 'audio/mpeg', body: mp3Body,
  });
  assert.equal(rec2.status, 200);
  assert.equal(rec2.data.name, 'ShackCore_2026-12-30_12-00-00-2.mp3');

  const info = await request(base, '/api/media/info', { tab: 'owner-media', cookie });
  assert.equal(info.status, 200);
  assert.equal(info.data.root, mediaRoot);
  assert.equal(info.data.dirs.sstvRx, path.join(mediaRoot, 'SSTV', 'rx'));
  assert.equal(info.data.dirs.recorderRx, path.join(mediaRoot, 'RECORDER', 'rx'));

  const imported = await request(base, '/api/media/import?target=recorder', {
    tab: 'owner-media', cookie, fileName: 'ShackCore_2026-12-29_10-00-00.mp3', contentType: 'audio/mpeg', body: Buffer.alloc(300, 0x44),
  });
  assert.equal(imported.status, 200);
  assert.equal(imported.data.target, 'recorder');
  assert.equal(imported.data.name, 'ShackCore_2026-12-29_10-00-00.mp3');
  assert.equal(fs.existsSync(path.join(mediaRoot, 'RECORDER', 'rx', 'ShackCore_2026-12-29_10-00-00.mp3')), true);

  const txImport = await request(base, '/api/media/import?target=sstv-tx', {
    tab: 'owner-media', cookie, fileName: 'sstv-import-test.jpg', contentType: 'image/jpeg', body: Buffer.alloc(300, 0x45),
  });
  assert.equal(txImport.status, 200);
  assert.equal(txImport.data.name, 'sstv-import-test.jpg');
  const txList = await request(base, '/api/sstv/tx/files', { tab: 'owner-media', cookie });
  assert.equal(txList.status, 200);
  assert.ok(txList.data.images.some((image) => image.name === 'sstv-import-test.jpg'));
  const txFile = await request(base, '/api/sstv/tx/file?name=sstv-import-test.jpg', { tab: 'owner-media', cookie, binary: true });
  assert.equal(txFile.status, 200);
  assert.equal(txFile.headers.get('content-type'), 'image/jpeg');
  assert.equal(txFile.buffer.length, 300);
  const txDelete = await request(base, '/api/sstv/tx/delete', { tab: 'owner-media', cookie, body: { name: 'sstv-import-test.jpg' } });
  assert.equal(txDelete.status, 200);
  assert.equal(txDelete.data.name, 'sstv-import-test.jpg');
  assert.equal(fs.existsSync(path.join(mediaRoot, 'SSTV', 'tx', 'sstv-import-test.jpg')), false);

  const recList = await request(base, '/api/recorder/files', { tab: 'owner-media', cookie });
  assert.equal(recList.status, 200);
  assert.ok(recList.data.files.some((file) => file.name === rec1.data.name));
  const recFile = await request(base, '/api/recorder/file?name=' + encodeURIComponent(rec1.data.name), { tab: 'owner-media', cookie, binary: true });
  assert.equal(recFile.status, 200);
  assert.equal(recFile.headers.get('content-type'), 'audio/mpeg');
  const recDelete = await request(base, '/api/recorder/delete', { tab: 'owner-media', cookie, body: { name: rec2.data.name } });
  assert.equal(recDelete.status, 200);
  assert.equal(fs.existsSync(path.join(mediaRoot, 'RECORDER', 'rx', rec2.data.name)), false);

  const diffImport = await request(base, '/api/media/import?target=diffusion', {
    tab: 'owner-media', cookie, fileName: 'diffusion-import-test.mp3', contentType: 'audio/mpeg', body: Buffer.alloc(300, 0x46),
  });
  assert.equal(diffImport.status, 200);
  assert.equal(diffImport.data.name, 'diffusion-import-test.mp3');
  const diffList = await request(base, '/api/diffusion/files', { tab: 'owner-media', cookie });
  assert.equal(diffList.status, 200);
  assert.ok(diffList.data.files.some((file) => file.name === 'diffusion-import-test.mp3'));
  const diffFile = await request(base, '/api/diffusion/file?name=diffusion-import-test.mp3', { tab: 'owner-media', cookie, binary: true });
  assert.equal(diffFile.status, 200);
  assert.equal(diffFile.headers.get('content-type'), 'audio/mpeg');
  const diffDelete = await request(base, '/api/diffusion/delete', { tab: 'owner-media', cookie, body: { name: 'diffusion-import-test.mp3' } });
  assert.equal(diffDelete.status, 200);
  assert.equal(fs.existsSync(path.join(mediaRoot, 'DIFFUSION', 'tx', 'diffusion-import-test.mp3')), false);
  const startMissing = await request(base, '/api/diffusion/start-file', { tab: 'owner-media', cookie, body: { name: 'missing.wav' } });
  assert.equal(startMissing.status, 404);
});
