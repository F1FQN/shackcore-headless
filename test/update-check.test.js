'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { compareVersions, validateManifest, fetchManifest } = require('../lib/update-check');

test('update-check compare les versions sémantiques', () => {
  assert.equal(compareVersions('1.0.35', '1.0.34'), 1);
  assert.equal(compareVersions('1.0.34', '1.0.34'), 0);
  assert.equal(compareVersions('1.0.33', '1.0.34'), -1);
  assert.equal(compareVersions('1.0.34-beta', '1.0.34'), -1);
  assert.equal(compareVersions('1.0.34', '1.0.34-beta'), 1);
  assert.equal(compareVersions('bad', '1.0.34'), 0);
});

test('update-check valide un manifeste ShackCore et ses pages localisées', () => {
  const site = new URL('https://shackcore.eu');
  const manifest = validateManifest({
    product: 'ShackCore',
    version: '1.0.35',
    downloadPages: {
      fr: 'https://shackcore.eu/fr/telechargements',
      en: 'https://evil.example/downloads',
      de: 'https://shackcore.eu/de/downloads',
    },
  }, site);
  assert.equal(manifest.version, '1.0.35');
  assert.equal(manifest.downloadPages.fr, 'https://shackcore.eu/fr/telechargements');
  assert.equal(manifest.downloadPages.en, undefined);
  assert.equal(manifest.downloadPages.de, undefined);
});

test('update-check récupère le manifeste local et compare la version', async () => {
  let seenQuery = '';
  const server = http.createServer((req, res) => {
    seenQuery = new URL(req.url, 'http://localhost').searchParams.get('current') || '';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      product: 'ShackCore',
      version: '1.0.35',
      downloadPages: { fr: `http://127.0.0.1:${server.address().port}/fr/telechargements` },
    }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const site = `http://127.0.0.1:${server.address().port}`;
    const result = await fetchManifest(site, '1.0.34');
    assert.equal(result.ok, true);
    assert.equal(result.available, true);
    assert.equal(result.latestVersion, '1.0.35');
    assert.equal(seenQuery, '1.0.34');
    const same = await fetchManifest(site, '1.0.35');
    assert.equal(same.available, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
