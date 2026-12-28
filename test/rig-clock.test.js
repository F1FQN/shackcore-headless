'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { HamlibRig } = require('../lib/hamlib-rig');
const {
  localClockParts, icomClockFrames, nextMinuteDelay, RigClockSync,
} = require('../lib/rig-clock');

test('horloge locale : heure d’hiver et heure d’été Europe/Paris', () => {
  const winter = localClockParts(new Date('2026-12-28T12:48:30Z'), 'Europe/Paris');
  assert.deepEqual({ ...winter, timeZone: undefined }, {
    year: 2026, month: 12, day: 28, hour: 13, minute: 48, second: 30,
    utcOffsetMinutes: 60, timeZone: undefined,
  });
  const summer = localClockParts(new Date('2026-07-15T10:00:00Z'), 'Europe/Paris');
  assert.equal(summer.hour, 12);
  assert.equal(summer.utcOffsetMinutes, 120);
});

test('trames CI-V IC-7300 : heure, offset, date, sans secondes', () => {
  const frames = icomClockFrames({
    year: 2026, month: 12, day: 28, hour: 13, minute: 50, utcOffsetMinutes: 60,
  });
  assert.deepEqual(frames, [
    [0x1A, 0x05, 0x00, 0x95, 0x13, 0x50],
    [0x1A, 0x05, 0x00, 0x96, 0x01, 0x00, 0x00],
    [0x1A, 0x05, 0x00, 0x94, 0x20, 0x26, 0x12, 0x28],
  ]);
  const negative = icomClockFrames({
    year: 2026, month: 1, day: 2, hour: 3, minute: 4, utcOffsetMinutes: -210,
  });
  assert.deepEqual(negative[1], [0x1A, 0x05, 0x00, 0x96, 0x03, 0x30, 0x01]);
});

test('le réglage attend le début de minute', () => {
  assert.equal(nextMinuteDelay(new Date('2026-01-01T12:00:30.000Z')), 30100);
  assert.ok(Math.abs(nextMinuteDelay(new Date('2026-01-01T12:00:59.950Z')) - 150) <= 1);
});

test('HamlibRig.setClock envoie les trois trames dans l’ordre', async () => {
  const rig = Object.create(HamlibRig.prototype);
  rig.config = { rig: { model: 3073, civAddr: 0x94 } };
  rig.connected = true;
  rig.radio = { ptt: false };
  const sent = [];
  rig._sendIcomRawFrame = async (frame) => { sent.push(frame); return { ok: true }; };
  const result = await rig.setClock({
    year: 2026, month: 12, day: 28, hour: 13, minute: 50, utcOffsetMinutes: 60,
  });
  assert.equal(result.ok, true);
  assert.deepEqual(sent.map((f) => f[3]), [0x95, 0x96, 0x94]);
});

test('HamlibRig.setClock refuse un modèle non IC-7300', async () => {
  const rig = Object.create(HamlibRig.prototype);
  rig.config = { rig: { model: 9999 } };
  rig.connected = true;
  rig.radio = { ptt: false };
  const result = await rig.setClock({ year: 2026, month: 1, day: 1, hour: 0, minute: 0, utcOffsetMinutes: 0 });
  assert.equal(result.ok, false);
  assert.match(result.error, /IC-7300/);
});

test('RigClockSync envoie l’heure locale via setClock et diffère si NTP absent', async () => {
  const calls = [];
  const manager = {
    rig: { connected: true }, pttActive: false,
    command: async (action, payload) => { calls.push({ action, payload }); return { ok: true }; },
  };
  const fixed = new Date('2026-12-28T12:50:00Z');
  const clock = new RigClockSync(manager, {
    getTimeZone: () => 'Europe/Paris',
    now: () => fixed,
    isTimeSynchronized: async () => true,
    log: () => {},
  });
  clock.running = true;
  await clock._tick();
  clock.stop();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].action, 'setClock');
  assert.equal(calls[0].payload.hour, 13);
  assert.equal(calls[0].payload.utcOffsetMinutes, 60);

  calls.length = 0;
  const clock2 = new RigClockSync(manager, {
    getTimeZone: () => 'Europe/Paris', now: () => fixed,
    isTimeSynchronized: async () => false, log: () => {},
  });
  clock2.running = true;
  await clock2._tick();
  clock2.stop();
  assert.equal(calls.length, 0);
});
