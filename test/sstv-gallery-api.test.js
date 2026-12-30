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
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + pathname, {
    method: options.method || (options.body === undefined ? 'GET' : 'POST'),
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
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

test('API galerie SSTV : liste, fichier, téléchargement et suppression propriétaire', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shack-gallery-api-'));
  const mediaRoot = path.join(dir, 'media');
  const galleryDir = path.join(mediaRoot, 'SSTV', 'rx');
  fs.mkdirSync(galleryDir, { recursive: true });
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
      HOST: '0.0.0.0',
      PORT: String(port),
      SHACKCORE_HTTPS_PORT: '0',
      SHACKCORE_CONFIG: configFile,
      SHACKCORE_AUTH_STATE: path.join(dir, 'auth-state.json'),
      SHACKCORE_AUTH_LOG: path.join(dir, 'connections.log'),
      SHACKCORE_MEDIA_DIR: mediaRoot,
      SHACKCORE_SSTV_DIR: path.join(dir, 'legacy-sstv-absent'),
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

  const unauth = await request(base, '/api/sstv/gallery');
  assert.equal(unauth.status, 401);

  const login = await request(base, '/api/auth/session', { tab: 'owner-gallery', body: {} });
  assert.equal(login.status, 200);
  assert.equal(login.data.role, 'owner');
  const cookie = login.cookie;

  const oldFile = path.join(galleryDir, 'sstv-Martin1-20261230-120000.png');
  const newFile = path.join(galleryDir, 'sstv-PD120-20261230-120010.png');
  fs.writeFileSync(oldFile, pngHeader(640, 496));
  fs.writeFileSync(newFile, pngHeader(320, 256));
  fs.utimesSync(oldFile, new Date('2026-12-30T10:00:00Z'), new Date('2026-12-30T10:00:00Z'));
  fs.utimesSync(newFile, new Date('2026-12-30T12:00:00Z'), new Date('2026-12-30T12:00:00Z'));

  const list = await request(base, '/api/sstv/gallery', { tab: 'owner-gallery', cookie });
  assert.equal(list.status, 200);
  assert.equal(list.data.total, 2);
  assert.equal(list.data.canDelete, true);
  assert.equal(list.data.sessionOnly, false);
  assert.equal(list.data.images[0].name, 'sstv-PD120-20261230-120010.png');
  assert.equal(list.data.images[0].width, 320);

  const file = await request(base, '/api/sstv/gallery/file?name=sstv-Martin1-20261230-120000.png&tab=owner-gallery', { cookie, binary: true });
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'image/png');
  assert.equal(file.buffer.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');

  const download = await request(base, '/api/sstv/gallery/file?name=sstv-Martin1-20261230-120000.png&tab=owner-gallery&download=1', { cookie, binary: true });
  assert.equal(download.status, 200);
  assert.match(download.headers.get('content-disposition') || '', /^attachment; filename=/);

  const traversal = await request(base, '/api/sstv/gallery/file?name=..%2Fconfig.json&tab=owner-gallery', { cookie });
  assert.equal(traversal.status, 404);

  const del = await request(base, '/api/sstv/gallery/delete', { tab: 'owner-gallery', cookie, body: { name: 'sstv-Martin1-20261230-120000.png' } });
  assert.equal(del.status, 200);
  assert.equal(fs.existsSync(oldFile), false);

  const after = await request(base, '/api/sstv/gallery', { tab: 'owner-gallery', cookie });
  assert.equal(after.status, 200);
  assert.equal(after.data.total, 1);
  assert.equal(after.data.images[0].name, 'sstv-PD120-20261230-120010.png');
});
