'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveBindHost, probeHost, urlHost } = require('../lib/bind-host');

test('le HOST hérité du shell (nom de machine) est ignoré', () => {
  assert.deepEqual(resolveBindHost({ HOST: 'ms-7c56' }), { host: '0.0.0.0', ignored: 'ms-7c56' });
});

test('une adresse d’écoute explicite dans HOST reste honorée', () => {
  assert.deepEqual(resolveBindHost({ HOST: '127.0.0.1' }), { host: '127.0.0.1', ignored: '' });
  assert.deepEqual(resolveBindHost({ HOST: '192.168.1.252' }), { host: '192.168.1.252', ignored: '' });
  assert.deepEqual(resolveBindHost({ HOST: '::1' }), { host: '::1', ignored: '' });
  assert.deepEqual(resolveBindHost({ HOST: 'localhost' }), { host: 'localhost', ignored: '' });
});

test('SHACKCORE_HOST est prioritaire et accepte un nom d’hôte', () => {
  assert.deepEqual(
    resolveBindHost({ SHACKCORE_HOST: 'ms-7c56', HOST: 'ms-7c56' }),
    { host: 'ms-7c56', ignored: '' },
  );
  assert.deepEqual(
    resolveBindHost({ SHACKCORE_HOST: '127.0.0.1', HOST: '192.168.1.252' }),
    { host: '127.0.0.1', ignored: '' },
  );
});

test('la sonde locale interroge 127.0.0.1 quand le serveur écoute sur 0.0.0.0', () => {
  assert.equal(probeHost('0.0.0.0'), '127.0.0.1');
  assert.equal(probeHost('::'), '127.0.0.1');
  assert.equal(probeHost(''), '127.0.0.1');
  assert.equal(probeHost('192.168.1.252'), '192.168.1.252');
});

test('les adresses IPv6 sont mises entre crochets dans une URL', () => {
  assert.equal(urlHost('::1'), '[::1]');
  assert.equal(urlHost('127.0.0.1'), '127.0.0.1');
});
