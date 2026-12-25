'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('events');
const { HamlibRig } = require('../lib/hamlib-rig');

function fakeChild() {
  const child = new EventEmitter();
  child.stderr = new EventEmitter();
  child.stderr.setEncoding = () => {};
  child.exitCode = null;
  child.signalCode = null;
  child.kill = () => true;
  return child;
}

function rigForTest() {
  const rig = new HamlibRig({
    rig: { mode: 'hamlib', autoReconnect: true, spectrum: false },
    scope: {},
    memories: [],
  });
  rig.on('error', () => {});
  return rig;
}

test('start attend la sortie de l’ancien rigctld avant de relancer la chaîne CAT', async () => {
  const rig = rigForTest();
  let killed = 0;
  const child = fakeChild();
  child.kill = () => {
    killed++;
    setTimeout(() => {
      child.exitCode = 0;
      child.emit('exit', 0);
    }, 60);
    return true;
  };
  rig.child = child;

  const order = [];
  child.once('exit', () => order.push('exit'));
  rig._loadCaps = async () => { order.push('caps'); };
  rig.startupRigctlWake = async () => { order.push('wake'); };
  rig._spawnRigctld = async () => { order.push('spawn'); };
  rig._wakeRadioAtStartup = async () => { order.push('wake-radio'); };
  rig._initialDump = async () => true;
  rig._startPolling = () => { order.push('poll'); };
  rig._enableScope = async () => {};

  await rig.start();

  assert.equal(killed, 1);
  assert.deepEqual(order, ['exit', 'caps', 'wake', 'spawn', 'wake-radio', 'poll']);
  assert.equal(rig.child, null);
  await rig.stop();
});

test('la sortie tardive d’un ancien rigctld ne déclenche pas de reconnexion', () => {
  const rig = rigForTest();
  let scheduled = 0;
  rig._scheduleReconnect = () => { scheduled++; };
  rig.running = true;
  rig.connected = true;

  const oldChild = fakeChild();
  const newChild = fakeChild();
  rig._attachChild(oldChild);
  rig._attachChild(newChild);

  oldChild.emit('exit', 0, null);
  assert.equal(scheduled, 0, 'un ancien processus ne doit pas toucher la liaison courante');

  newChild.emit('exit', 0, 'SIGTERM');
  assert.equal(scheduled, 1, 'le processus courant doit encore déclencher la reconnexion');
  assert.equal(rig.child, null);
  assert.match(rig.lastError, /rigctld arrêté/);
});

test('la fermeture tardive d’un ancien client rigctld est ignorée', () => {
  const rig = rigForTest();
  let closed = 0;
  rig._onClientClosed = () => { closed++; };

  const oldClient = new EventEmitter();
  const newClient = new EventEmitter();
  rig._attachClient(oldClient);
  rig._attachClient(newClient);

  oldClient.emit('close');
  assert.equal(closed, 0);
  newClient.emit('close');
  assert.equal(closed, 1);
});
