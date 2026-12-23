'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { QsoLog } = require('../lib/qso-log');

function tempLog() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shackcore-qso-'));
  const file = path.join(dir, 'qso-log.json');
  return { dir, file, log: new QsoLog(file) };
}

test('journal QSO : ajout, modification, suppression et persistance', () => {
  const { dir, file, log } = tempLog();
  try {
    const entry = log.upsert({
      call: 'f1abc', utc: '2026-12-22T21:55', band: '20m', freq: 14.236,
      mode: 'RADEv1', rstSent: '59', rstRcvd: '59', grid: 'jn18aa', name: 'Jean', notes: 'Test',
    });
    assert.equal(entry.call, 'F1ABC');
    assert.equal(entry.grid, 'JN18AA');
    assert.equal(log.list().length, 1);

    const updated = log.upsert({ ...entry, rstRcvd: '57', notes: 'Corrigé' });
    assert.equal(updated.id, entry.id);
    assert.equal(updated.rstRcvd, '57');
    assert.equal(log.list()[0].notes, 'Corrigé');

    const reloaded = new QsoLog(file);
    assert.equal(reloaded.list().length, 1);
    assert.equal(reloaded.list()[0].call, 'F1ABC');
    assert.equal(reloaded.remove(entry.id), true);
    assert.equal(reloaded.list().length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('journal QSO : export ADIF et réimport', () => {
  const { dir, file, log } = tempLog();
  try {
    log.upsert({
      call: 'F1FQN', utc: '2026-12-22T21:55', band: '20m', freq: 14.236,
      mode: 'RADEv1', rstSent: '59', rstRcvd: '58', grid: 'JN25KT', name: 'Patrick',
      notes: 'Essai ADIF',
    });
    const adif = log.toAdif();
    assert.match(adif, /<ADIF_VER:5>3\.1\.4/);
    assert.match(adif, /<CALL:5>F1FQN/);
    assert.match(adif, /<QSO_DATE:8>20261222/);
    assert.match(adif, /<TIME_ON:6>215500/);

    const imported = new QsoLog(path.join(dir, 'import.json'));
    assert.equal(imported.importAdif(adif), 1);
    const item = imported.list()[0];
    assert.equal(item.call, 'F1FQN');
    assert.equal(item.utc, '2026-12-22T21:55');
    assert.equal(item.freq, 14.236);
    assert.equal(item.notes, 'Essai ADIF');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('journal QSO : indicatif obligatoire', () => {
  const { dir, log } = tempLog();
  try {
    assert.throws(() => log.upsert({ call: '   ' }), /Indicatif requis/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
