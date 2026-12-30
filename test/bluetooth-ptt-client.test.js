'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const http = require('http');

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fakeXdotool(title) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shackcore-xdotool-'));
  const script = path.join(dir, 'xdotool');
  const log = path.join(dir, 'calls.log');
  fs.writeFileSync(script, `#!/bin/sh
if [ "$1" = "getactivewindow" ]; then
  printf '%s\\n' "\${FAKE_WINDOW_TITLE:-Other}"
  exit 0
fi
printf '%s\\n' "$*" >> "$FAKE_XDOTOOL_LOG"
`, { mode: 0o755 });
  fs.writeFileSync(log, '');
  return { dir, script, log, title };
}

test('le relais client utilise les arguments xdotool attendus', () => {
  const client = require('../tools/bluetooth-ptt-client');
  assert.deepEqual(client.spaceKeyArgs(true), ['keydown', 'space']);
  assert.deepEqual(client.spaceKeyArgs(false), ['keyup', 'space']);
});

test('le relais client n’envoie Espace que si la fenêtre ShackCore est active', async () => {
  const fake = fakeXdotool('IC-7300 · CAT Control Desk — Mozilla Firefox');
  const old = {
    xdotool: process.env.SHACKCORE_XDOTOOL,
    title: process.env.FAKE_WINDOW_TITLE,
    log: process.env.FAKE_XDOTOOL_LOG,
  };
  try {
    process.env.SHACKCORE_XDOTOOL = fake.script;
    process.env.FAKE_WINDOW_TITLE = fake.title;
    process.env.FAKE_XDOTOOL_LOG = fake.log;
    delete require.cache[require.resolve('../tools/bluetooth-ptt-client')];
    const client = require('../tools/bluetooth-ptt-client');
    assert.equal(client.injectSpace(true), true);
    await wait(100);
    assert.equal(client.injectSpace(false), true);
    await wait(100);
    assert.deepEqual(fs.readFileSync(fake.log, 'utf8').trim().split('\n'), [
      'keydown space',
      'keyup space',
    ]);
  } finally {
    for (const [key, value] of Object.entries(old)) {
      const envKey = key === 'xdotool' ? 'SHACKCORE_XDOTOOL' : (key === 'title' ? 'FAKE_WINDOW_TITLE' : 'FAKE_XDOTOOL_LOG');
      if (value === undefined) delete process.env[envKey];
      else process.env[envKey] = value;
    }
    delete require.cache[require.resolve('../tools/bluetooth-ptt-client')];
    fs.rmSync(fake.dir, { recursive: true, force: true });
  }
});

test('le relais client ignore un appui si une autre fenêtre est active', async () => {
  const fake = fakeXdotool('Terminal');
  const old = {
    xdotool: process.env.SHACKCORE_XDOTOOL,
    title: process.env.FAKE_WINDOW_TITLE,
    log: process.env.FAKE_XDOTOOL_LOG,
  };
  try {
    process.env.SHACKCORE_XDOTOOL = fake.script;
    process.env.FAKE_WINDOW_TITLE = fake.title;
    process.env.FAKE_XDOTOOL_LOG = fake.log;
    delete require.cache[require.resolve('../tools/bluetooth-ptt-client')];
    const client = require('../tools/bluetooth-ptt-client');
    assert.equal(client.injectSpace(true), false);
    await wait(100);
    assert.equal(client.injectSpace(false), false);
    assert.equal(fs.readFileSync(fake.log, 'utf8'), '');
  } finally {
    for (const [key, value] of Object.entries(old)) {
      const envKey = key === 'xdotool' ? 'SHACKCORE_XDOTOOL' : (key === 'title' ? 'FAKE_WINDOW_TITLE' : 'FAKE_XDOTOOL_LOG');
      if (value === undefined) delete process.env[envKey];
      else process.env[envKey] = value;
    }
    delete require.cache[require.resolve('../tools/bluetooth-ptt-client')];
    fs.rmSync(fake.dir, { recursive: true, force: true });
  }
});

test('l’installateur autostart installe et retire l’entrée de session', () => {
  const root = path.join(__dirname, '..');
  const installer = path.join(root, 'tools', 'install-bt-ptt-client-autostart.sh');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'shackcore-autostart-'));
  const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home, '.config') };
  try {
    const install = spawnSync(installer, [], { env, encoding: 'utf8' });
    assert.equal(install.status, 0, install.stderr);
    const target = path.join(home, '.config', 'autostart', 'shackcore-bt-ptt-client.desktop');
    const text = fs.readFileSync(target, 'utf8');
    assert.match(text, /^\[Desktop Entry\]/);
    assert.match(text, /Exec=".*run-bt-ptt-client\.sh"/);
    assert.match(text, /Path=.*icom7300/);
    assert.match(text, /X-GNOME-Autostart-enabled=true/);
    const remove = spawnSync(installer, ['--remove'], { env, encoding: 'utf8' });
    assert.equal(remove.status, 0, remove.stderr);
    assert.equal(fs.existsSync(target), false);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('le relais client détecte un serveur ShackCore local par /api/health', async () => {
  const client = require('../tools/bluetooth-ptt-client');
  let mode = 'ok';
  const server = http.createServer((req, res) => {
    if (req.url !== '/api/health') {
      res.writeHead(404); res.end(); return;
    }
    res.setHeader('Content-Type', 'application/json');
    if (mode === 'ok') res.end(JSON.stringify({ ok: true, version: '9.9.9', clients: 2, uptime: 1 }));
    else if (mode === 'bad') res.end(JSON.stringify({ ok: true, version: '9.9.9' }));
    else {
      res.writeHead(500);
      res.end(JSON.stringify({ ok: false }));
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const found = await client.findLocalShackCore({ httpPort: port, httpsPort: 0 });
    assert.deepEqual(found, { port, secure: false, clients: 2, version: '9.9.9' });
    mode = 'bad';
    assert.equal(await client.findLocalShackCore({ httpPort: port, httpsPort: 0 }), null);
    mode = 'error';
    assert.equal(await client.findLocalShackCore({ httpPort: port, httpsPort: 0 }), null);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('le contrôleur suspend et réactive le relais selon le serveur local', async () => {
  const { RelayModeController } = require('../tools/bluetooth-ptt-client');
  const ptt = {
    started: false,
    starts: 0,
    pauses: 0,
    stops: 0,
    async start() { this.starts += 1; this.started = true; },
    async pause() { this.pauses += 1; this.started = false; },
    async stop() { this.stops += 1; this.started = false; },
  };
  let local = true;
  const messages = [];
  const controller = new RelayModeController({
    ptt,
    checkLocal: async () => (local ? { port: 7300, secure: false, clients: 1, version: '1.0.0' } : null),
    log: (message) => messages.push(message),
    intervalMs: 60000,
  });
  await controller.refresh();
  assert.equal(ptt.starts, 0);
  assert.equal(ptt.pauses, 0);
  assert.match(messages.at(-1), /suspendu/);
  local = false;
  await controller.refresh();
  assert.equal(ptt.starts, 1);
  assert.equal(ptt.started, true);
  local = true;
  await controller.refresh();
  assert.equal(ptt.pauses, 1);
  assert.equal(ptt.starts, 1);
  assert.equal(ptt.started, false);
  local = false;
  await controller.refresh();
  assert.equal(ptt.starts, 2);
  assert.equal(ptt.started, true);
  await controller.refresh();
  assert.equal(ptt.starts, 2);
  await controller.stop();
  assert.equal(ptt.stops, 1);
});

test('le relais client distant est documenté et exposé par npm', () => {
  const root = path.join(__dirname, '..');
  const client = fs.readFileSync(path.join(root, 'tools', 'bluetooth-ptt-client.js'), 'utf8');
  assert.match(client, /BluetoothPtt/);
  assert.match(client, /getactivewindow/);
  assert.match(client, /keydown/);
  assert.match(client, /keyup/);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['bt-ptt-client'], 'node tools/bluetooth-ptt-client.js');
  for (const name of ['manual.md', 'manual.en.md', 'manual.es.md', 'manual.it.md', 'manual.pt.md']) {
    const text = fs.readFileSync(path.join(root, 'docs', 'manual', name), 'utf8');
    assert.match(text, /bluetooth-ptt-client\.js/, name);
    assert.match(text, /xdotool/, name);
    assert.match(text, /install-bt-ptt-client-autostart\.sh/, name);
    assert.match(text, /api\/health/, name);
  }
  for (const name of ['README.md', 'README.en.md', 'README.es.md', 'README.it.md', 'README.pt.md']) {
    const text = fs.readFileSync(path.join(root, name), 'utf8');
    assert.match(text, /bluetooth-ptt-client\.js/, name);
    assert.match(text, /xdotool/, name);
    assert.match(text, /install-bt-ptt-client-autostart\.sh/, name);
    assert.match(text, /api\/health/, name);
  }
  const launcher = fs.readFileSync(path.join(root, 'tools', 'run-bt-ptt-client.sh'), 'utf8');
  assert.match(launcher, /bluetooth-ptt-client\.js/);
  assert.match(launcher, /\.nvm\/versions\/node/);
});
