'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { StationReporter } = require('../lib/station-report');

const AAD = Buffer.from('ShackCore-profile-v1');

function decryptProfile(envelope, privateKey) {
  const aesKey = crypto.privateDecrypt({
    key: privateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256',
  }, Buffer.from(envelope.key, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, Buffer.from(envelope.iv, 'base64'));
  decipher.setAAD(AAD);
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.data, 'base64')), decipher.final()]).toString('utf8'));
}

test('station-report chiffre le profil et signale les mises à jour', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 3072 });
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' });
  const kid = crypto.createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('base64url');
  const events = [];
  const server = http.createServer(async (req, res) => {
    if (req.url === '/api/privacy/public-key') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, kid, publicKeyPem }));
      return;
    }
    if (req.url === '/api/station/report' && req.method === 'POST') {
      let body = '';
      for await (const chunk of req) body += chunk;
      const parsed = JSON.parse(body);
      events.push(parsed);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    res.writeHead(404); res.end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shackcore-report-'));
  const configFile = path.join(dir, 'config.json');
  const config = {
    station: { callsign: 'F1FQN', operator: 'Patrick', qra: 'JN25KT' },
    rig: { model: 3073 },
    privacy: {
      updateCheck: true, shareVersion: true, shareStation: true,
      policyVersion: 1, promptSeenVersion: 1,
      versionConsentAt: 100, stationConsentAt: 200,
    },
  };
  const version = '1.0.35';
  const reporter = new StationReporter({
    siteUrl: `http://127.0.0.1:${server.address().port}`,
    version,
    configFile,
    getConfig: () => config,
    getReadiness: async () => true,
  });
  try {
    await reporter.start();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const sync = events.find((e) => e.event === 'sync');
    assert.ok(sync, 'sync émis');
    assert.equal(sync.shareVersion, true);
    assert.equal(sync.shareStation, true);
    assert.equal(sync.profile.kid, kid);
    assert.deepEqual(decryptProfile(sync.profile, privateKey), {
      callsign: 'F1FQN', operator: 'Patrick', qra: 'JN25KT', rigModel: 3073, rigLabel: 'IC-7300',
    });
    assert.ok(events.some((e) => e.event === 'ready'), 'ready émis');
    reporter.stop();

    const next = new StationReporter({
      siteUrl: `http://127.0.0.1:${server.address().port}`,
      version: '1.0.36',
      configFile,
      getConfig: () => config,
      getReadiness: async () => true,
    });
    await next.start();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const upgrade = events.find((e) => e.event === 'upgrade');
    assert.ok(upgrade, 'upgrade émis');
    assert.equal(upgrade.fromVersion, '1.0.35');
    assert.equal(upgrade.toVersion, '1.0.36');
    config.privacy.shareVersion = false;
    config.privacy.shareStation = false;
    await next.onPrivacyChanged({});
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.ok(events.some((e) => e.event === 'forget'), 'forget émis après retrait du partage');
    next.stop();
  } finally {
    reporter.stop();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
