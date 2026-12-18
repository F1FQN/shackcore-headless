'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { parseCaps, fallbackCaps } = require('../lib/caps');

test('capacités de repli IC-7300', () => {
  const c = fallbackCaps();
  assert.equal(c.modelId, 3073);
  assert.ok(c.modes.includes('USB'));
  assert.ok(c.modes.includes('CW'));
  assert.ok(c.functions.includes('NB'));
  assert.ok(c.levels.some((l) => l.name === 'AF' && l.max === 1));
  assert.ok(c.levels.some((l) => l.name === 'RFPOWER_METER_WATTS'));
});

test('analyse de la sortie réelle de rigctl -u', (t) => {
  let output;
  try {
    output = execFileSync('rigctl', ['-m', '3073', '-u'], { encoding: 'utf8', timeout: 12000 });
  } catch (_) {
    t.skip('rigctl/Hamlib non disponible');
    return;
  }
  const c = parseCaps(output);
  assert.equal(c.modelId, 3073);
  assert.equal(c.modelName, 'IC-7300');
  assert.ok(c.levels.length > 20);
  assert.ok(c.levels.find((l) => l.name === 'AF'));
  assert.ok(c.levels.find((l) => l.name === 'STRENGTH'));
  assert.ok(c.functions.includes('NR'));
  assert.ok(c.modes.includes('PKTUSB'));
  assert.equal(c.maxRit, 9999);
  // Fonctions utilisées par l'interface ShackCore avec Hamlib 5.
  for (const fn of ['NB', 'NR', 'COMP', 'RIT', 'XIT', 'LOCK', 'TUNER', 'SCOPE', 'SPECTRUM', 'SPECTRUM_HOLD', 'SEND_MORSE']) {
    assert.ok(c.functions.includes(fn), `fonction Hamlib absente : ${fn}`);
  }
  for (const lv of ['AF', 'RF', 'SQL', 'RFPOWER', 'MICGAIN', 'SPECTRUM_SPEED', 'SPECTRUM_REF', 'SPECTRUM_AVG']) {
    assert.ok(c.levels.some((l) => l.name === lv), `niveau Hamlib absent : ${lv}`);
  }
});

test('rigctld embarqué annonce les options multicast du scope (Hamlib 5)', (t) => {
  let output;
  try {
    output = execFileSync('rigctld', ['-L'], { encoding: 'utf8', timeout: 12000 });
  } catch (_) {
    t.skip('rigctld/Hamlib non disponible');
    return;
  }
  assert.match(output, /multicast_data_addr/);
  assert.match(output, /multicast_data_port/);
  assert.match(output, /poll_interval/);
});
