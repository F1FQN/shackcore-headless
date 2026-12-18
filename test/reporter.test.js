'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { FreeDvReporter, continentFromGrid } = require('../lib/freedv-reporter');

function clientWithStations() {
  const r = new FreeDvReporter();
  r._handleEvent('new_connection', { sid: 'a', callsign: 'F1ABC', grid_square: 'JN25aa', rx_only: false, version: 'FreeDV 2.4' });
  r._handleEvent('freq_change', { sid: 'a', freq: 14236000 });
  r._handleEvent('rx_report', { sid: 'a', receiver_callsign: 'F1ABC', callsign: 'K1XYZ', snr: 8, mode: 'RADEV1' });
  r._handleEvent('new_connection', { sid: 'b', callsign: 'F2DEF', grid_square: 'JN18bb', rx_only: true, version: 'FreeDV 2.4' });
  r._handleEvent('freq_change', { sid: 'b', freq: 7077000 });
  return { r };
}

test('FreeDV Reporter : stations, fréquence et SNR reçus', () => {
  const { r } = clientWithStations();
  const snap = r.snapshot();
  assert.equal(snap.count, 2);
  const a = snap.stations.find((s) => s.callsign === 'F1ABC');
  assert.ok(a);
  assert.equal(a.freqMHz, 14.236);
  assert.equal(a.snr, 8);
  assert.equal(a.rxCallsign, 'K1XYZ');
});

test('FreeDV Reporter : suppression et stations vides', () => {
  const { r } = clientWithStations();
  r._handleEvent('remove_connection', { sid: 'a' });
  const snap = r.snapshot();
  assert.equal(snap.count, 1);
  assert.equal(snap.stations[0].callsign, 'F2DEF');
});

test('FreeDV Reporter : filtre de compatibilité côté client', () => {
  const { r } = clientWithStations();
  const stations = r.snapshot().stations;
  const compatible = (s) => { const v = s.heardSnr ?? s.snr; return v !== null && Number(v) >= 0; };
  assert.equal(stations.filter(compatible).length, 1);
});


test('FreeDV Reporter : continents depuis le QRA Maidenhead', () => {
  assert.equal(continentFromGrid('JN25KT'), 'Europe');
  assert.equal(continentFromGrid('EM71HF'), 'Amérique du Nord');
  assert.equal(continentFromGrid('QM07KA'), 'Asie');
  assert.equal(continentFromGrid('QF56'), 'Océanie');
  assert.equal(continentFromGrid('GF15'), 'Amérique du Sud');
  assert.equal(continentFromGrid(''), 'Inconnu');
});
