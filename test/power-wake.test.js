'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('réveil : une seule action utilisateur, second appui simulé', () => {
  const html = read('public/index.html');
  const app = read('public/app.js');
  const rig = read('lib/hamlib-rig.js');

  // Message « Patientez » visible dans l'écran de veille.
  assert.match(html, /id="standbyTitle"/);
  assert.match(html, /id="standbySub"/);
  assert.match(app, /setStandbyBusy/);
  assert.match(app, /PATIENTEZ/);
  assert.match(app, /second appui automatique/i);

  // Le backend rejoue la trame CI-V de réveil et attend la libération du
  // port série avant d'écrire.
  assert.match(rig, /second appui automatique/i);
  assert.ok((rig.match(/await fh\.write\(frame\);/g) || []).length >= 2);
  assert.match(rig, /child\.once\('exit', finish\)/);
  // Si la trame n'a pas suffi, un cycle complet est rejoué automatiquement.
  assert.match(rig, /if \(!this\.connected\)/);
  assert.match(rig, /direct\.retry/);
  assert.match(rig, /nouveau cycle de réveil automatique/i);
});

test('setPower rejoue un cycle complet avant le repli Hamlib', async () => {
  const { HamlibRig } = require('../lib/hamlib-rig');
  const rig = new HamlibRig({
    rig: { mode: 'hamlib', autoReconnect: false },
    scope: {},
    memories: [],
  });
  let cycles = 0;
  rig.directCivWake = async () => {
    cycles++;
    return { ok: false, retry: true, error: 'pas de réponse' };
  };
  rig.request = async () => ({ ok: true, lines: ['1'], error: null });
  const res = await rig.setPower(true);
  assert.equal(cycles, 2, 'le cycle de réveil doit être rejoué une fois');
  assert.equal(res.ok, true);
});

test('arrêt rigctld : attend la sortie effective du processus', async () => {
  const { HamlibRig } = require('../lib/hamlib-rig');
  const rig = new HamlibRig({
    rig: { mode: 'hamlib', autoReconnect: false },
    scope: {},
    memories: [],
  });
  const child = new EventEmitter();
  child.exitCode = null;
  child.signalCode = null;
  let killed = 0;
  child.kill = () => {
    killed++;
    setTimeout(() => {
      child.exitCode = 0;
      child.emit('exit', 0);
    }, 60);
    return true;
  };
  rig.child = child;
  const started = Date.now();
  await rig.stop();
  const elapsed = Date.now() - started;
  assert.equal(killed, 1);
  assert.ok(elapsed >= 50, `stop() a rendu la main trop tôt (${elapsed} ms)`);
  assert.equal(rig.child, null);
});
